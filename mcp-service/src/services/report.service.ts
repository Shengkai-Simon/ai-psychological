import { supabase } from '../config/supabase';
import type { Tables, Enums } from '../types/database';
import { getAiAnalysis } from './gemini.service';
import { getEmbedding } from './embedding.service';

type Report = Tables<'reports'>;
type Participant = Tables<'participants'>;
type Answer = Tables<'answers'>;
type SessionStatus = Enums<'session_status'>;

// Explicit type for nested query result — avoids `as any`
type ParticipantWithAnswers = Participant & { answers: Answer[] };
type SessionWithParticipants = { participants: ParticipantWithAnswers[] };

/**
 * Fetches the report status and content for a given session.
 */
export const getReportBySessionId = async (
    sessionId: string
): Promise<{ status: SessionStatus; report: Report | null }> => {
    const { data: session, error } = await supabase
        .from('survey_sessions')
        .select('status')
        .eq('id', sessionId)
        .single();

    if (error || !session) {
        throw new Error('Survey session not found.');
    }

    // Fetch report separately to avoid join issues
    const { data: report } = await supabase
        .from('reports')
        .select('*')
        .eq('survey_session_id', sessionId)
        .maybeSingle();

    return {
        status: session.status as SessionStatus,
        report: report ?? null,
    };
};

// --- RAG: Retrieve relevant psychological knowledge ---

const getRelevantKnowledge = async (
    parent: Participant & { answers: Answer[] },
    child: Participant & { answers: Answer[] }
): Promise<string[]> => {
    try {
        const queryText = [
            `Child: age ${child.age}, gender ${child.gender}.`,
            child.answers.map((a) => `${a.question_id}: ${a.answer}`).join('. '),
            `Parent perspective: ${parent.answers.map((a) => `${a.question_id}: ${a.answer}`).join('. ')}`,
        ].join(' ');

        const embedding = await getEmbedding(queryText);

        const { data: chunks, error } = await supabase.rpc('match_knowledge', {
            query_embedding: embedding,
            match_count: 5,
        });

        if (error || !chunks) {
            console.warn('[RAG] match_knowledge returned error:', error?.message);
            return [];
        }

        return chunks.map((c) => `[${c.source}] ${c.content}`);
    } catch (err) {
        // Gracefully degrade — report still generates even if RAG fails
        console.warn('[RAG] Failed to retrieve knowledge chunks, continuing without RAG:', err);
        return [];
    }
};

// --- Prompt Engineering ---

const createAnalysisPrompt = (
    parent: Participant & { answers: Answer[] },
    child: Participant & { answers: Answer[] },
    knowledgeChunks: string[]
): string => {
    const formatAnswers = (p: Participant & { answers: Answer[] }) =>
        p.answers.map((a) => `- ${a.question_id}: ${a.answer}`).join('\n');

    const knowledgeSection =
        knowledgeChunks.length > 0
            ? `
# RELEVANT PSYCHOLOGICAL KNOWLEDGE
The following evidence-based knowledge is relevant to this case. Use it to inform and ground your analysis:

${knowledgeChunks.map((c, i) => `${i + 1}. ${c}`).join('\n\n')}

---`
            : '';

    return `
# ROLE & MISSION
You are an expert child psychologist. Your mission is to perform a multi-perspective analysis based on survey answers from a parent and their child. You must identify consistencies, discrepancies, and underlying psychological traits to generate a comprehensive, structured report in JSON format.
${knowledgeSection}

# INPUT DATA
Here is the data collected from the survey:

## Child's Profile
- Age: ${child.age}
- Gender: ${child.gender}

### Child's Answers
${formatAnswers(child)}

---

## Parent's Profile
- Age: ${parent.age}
- Gender: ${parent.gender}

### Parent's Answers (about the child)
${formatAnswers(parent)}

# ANALYSIS & OUTPUT REQUIREMENTS
Based on the data, you MUST perform the following analysis and structure your entire response as a single, valid JSON object.

1.  **Multi-perspective Analysis**: Compare the parent's and child's answers. Highlight key differences and similarities. What do these discrepancies or agreements imply?
2.  **Depth & Breadth Evaluation**: Assess the child's psychological state based on the combined answers. Evaluate traits related to anxiety, depression, social skills, and self-esteem.
3.  **Parenting Guidance**: Provide personalized, actionable parenting advice based on the analysis. The advice should be constructive and aimed at helping the parent understand and support their child better.
4.  **Visualized Data Suggestions**: Propose data points that could be visualized, such as a radar chart of key psychological traits (e.g., { "anxiety": 7, "social_skills": 4, "self_esteem": 5 }).

# FINAL JSON OUTPUT STRUCTURE (MANDATORY)
Your final output MUST be a single JSON object with the following structure. Do not include any text or formatting outside of this JSON structure.

\`\`\`json
{
  "multiPerspectiveAnalysis": {
    "summary": "A brief summary of the comparison between parent and child answers.",
    "keyDifferences": [
      {
        "topic": "Social Anxiety",
        "childsPerspective": "The child reports feeling very anxious in social situations.",
        "parentsPerspective": "The parent seems unaware of the extent of the child's social anxiety.",
        "implication": "This discrepancy suggests a communication gap or that the child is internalizing their struggles."
      }
    ]
  },
  "depthAndBreadthEvaluation": {
    "summary": "Overall psychological assessment of the child.",
    "traits": [
      { "trait": "Anxiety", "level": "High", "evidence": "Child's answers to Q3 and Q5 indicate significant worry and fear." },
      { "trait": "Self-Esteem", "level": "Moderate", "evidence": "Mixed responses regarding self-worth, with some positive indicators." }
    ]
  },
  "parentingGuidance": [
    {
      "area": "Communication",
      "advice": "Create a dedicated, distraction-free time to talk with your child daily. Use open-ended questions to encourage them to share more about their feelings."
    }
  ],
  "visualizedData": {
    "radarChart": {
      "Anxiety": 8,
      "Depression": 5,
      "SocialSkills": 4,
      "SelfEsteem": 6,
      "Resilience": 7
    }
  }
}
\`\`\`
`;
};

/**
 * Generates a psychological report for a completed survey session.
 * Triggered automatically when all participants have submitted their answers.
 */
export const generateReport = async (sessionId: string): Promise<void> => {
    console.log(`[ReportService] Starting report generation for session: ${sessionId}`);
    const MAX_RETRIES = 3;

    try {
        await supabase
            .from('survey_sessions')
            .update({ status: 'PROCESSING' })
            .eq('id', sessionId);

        // Fetch session with participants and their answers
        const { data: session, error: sessionError } = await supabase
            .from('survey_sessions')
            .select('*, participants(*, answers(*))')
            .eq('id', sessionId)
            .single();

        if (sessionError || !session) {
            throw new Error('Session not found.');
        }

        const participants = (session as unknown as SessionWithParticipants).participants;

        if (participants.length < 2) {
            throw new Error('Session is not ready for report generation.');
        }

        const parent = participants.find((p) => p.role === 'Parent');
        const child = participants.find((p) => p.role === 'Child');

        if (!parent || !child) {
            throw new Error('Session must have one Parent and one Child.');
        }

        // RAG: retrieve relevant knowledge before building the prompt
        console.log(`[ReportService] Retrieving relevant knowledge via RAG...`);
        const knowledgeChunks = await getRelevantKnowledge(parent, child);
        console.log(`[ReportService] Retrieved ${knowledgeChunks.length} knowledge chunk(s).`);

        let prompt = createAnalysisPrompt(parent, child, knowledgeChunks);
        let lastError: unknown = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                console.log(`[ReportService] AI analysis attempt ${attempt}/${MAX_RETRIES} for session ${sessionId}`);

                const aiResponseJson = await getAiAnalysis(prompt);

                const { error: insertError } = await supabase
                    .from('reports')
                    .insert({
                        survey_session_id: sessionId,
                        content: aiResponseJson as Record<string, unknown>,
                    });

                if (insertError) {
                    throw new Error(`Failed to save report: ${insertError.message}`);
                }

                await supabase
                    .from('survey_sessions')
                    .update({ status: 'COMPLETED' })
                    .eq('id', sessionId);

                console.log(`[ReportService] Successfully generated report for session: ${sessionId}`);
                return;
            } catch (error) {
                lastError = error;
                console.warn(`[ReportService] Attempt ${attempt} failed:`, error);
                if (attempt < MAX_RETRIES) {
                    prompt += `\n\n---\n\nATTENTION: Your previous response failed with the error: "${(error as Error).message}". You MUST ensure your entire output is a single, valid, complete JSON object. Please try again.`;
                }
            }
        }

        throw new Error(`AI analysis failed after ${MAX_RETRIES} attempts. Last error: ${(lastError as Error).message}`);
    } catch (error) {
        console.error(`[ReportService] Failed to generate report for session ${sessionId}:`, error);
        await supabase
            .from('survey_sessions')
            .update({ status: 'FAILED' })
            .eq('id', sessionId);
    }
};
