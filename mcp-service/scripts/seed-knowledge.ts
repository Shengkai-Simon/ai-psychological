/**
 * One-time script to seed the psychological knowledge base.
 * Run with: npx ts-node-dev --transpile-only scripts/seed-knowledge.ts
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenerativeAI } from '@google/generative-ai';

const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!
);

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const getEmbedding = async (text: string): Promise<number[]> => {
    const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2-preview' });
    const result = await model.embedContent(text);
    return result.embedding.values;
};

interface KnowledgeEntry {
    content: string;
    source: string;
    category: string;
}

const knowledgeBase: KnowledgeEntry[] = [
    // --- Anxiety ---
    {
        category: 'anxiety',
        source: 'DSM-5 Clinical Reference',
        content: 'Childhood anxiety disorders include Separation Anxiety Disorder, Social Anxiety Disorder, and Generalized Anxiety Disorder. Common signs include excessive worry, avoidance of feared situations, physical complaints (stomachaches, headaches), sleep difficulties, irritability, and clinginess. Children often lack the vocabulary to describe anxiety, so behavioral cues are key diagnostic indicators.',
    },
    {
        category: 'anxiety',
        source: 'Child Development Research (Anxiety)',
        content: 'Children with high anxiety often show a negativity bias: they overestimate threat and underestimate their ability to cope. Cognitive-behavioral techniques such as thought challenging, gradual exposure, and relaxation training are evidence-based interventions. Parents inadvertently reinforce anxiety by consistently allowing avoidance, so graduated approach is important.',
    },
    {
        category: 'anxiety',
        source: 'Parenting & Anxiety Management',
        content: 'Parental over-accommodation — doing things for the child to prevent distress — maintains and worsens childhood anxiety over time. Instead, parents should validate feelings while gently encouraging the child to face fears step by step. Calm, confident parental affect signals safety and models effective coping.',
    },

    // --- Depression ---
    {
        category: 'depression',
        source: 'DSM-5 Clinical Reference',
        content: 'Childhood depression may present differently from adult depression. Key symptoms include persistent sadness or irritability, loss of interest in previously enjoyed activities, fatigue, difficulty concentrating, changes in appetite or sleep, feelings of worthlessness, and in severe cases, thoughts of death. Irritability rather than sadness is a hallmark in children.',
    },
    {
        category: 'depression',
        source: 'Child Development Research (Depression)',
        content: 'Risk factors for childhood depression include family history of mood disorders, exposure to chronic stress or trauma, negative cognitive styles, poor peer relationships, and academic difficulties. Protective factors include strong parent-child attachment, social support, positive school environment, and sense of mastery and competence.',
    },

    // --- Self-Esteem ---
    {
        category: 'self_esteem',
        source: 'Developmental Psychology: Self-Concept',
        content: 'Self-esteem in middle childhood (6-12 years) becomes increasingly differentiated across domains: academic, social, physical, and behavioral. Children compare themselves to peers (social comparison). Parents who praise effort rather than fixed ability foster a growth mindset and resilient self-esteem. Unconditional love separate from performance is foundational.',
    },
    {
        category: 'self_esteem',
        source: 'Parenting for Confidence',
        content: 'To build healthy self-esteem, parents should: provide specific, genuine praise focused on effort and process; allow children age-appropriate autonomy and decision-making; avoid criticism that targets the child\'s character rather than their behavior; celebrate mistakes as learning opportunities; and ensure the child experiences areas of competence and mastery.',
    },

    // --- Social Skills ---
    {
        category: 'social_skills',
        source: 'Social Development in Childhood',
        content: 'Social competence in children involves reading social cues, perspective-taking (theory of mind), emotion regulation, conflict resolution, and cooperative play. Children with poor social skills are at elevated risk for peer rejection, loneliness, and later mental health problems. Social skills are teachable through modeling, role-play, and structured peer interaction.',
    },
    {
        category: 'social_skills',
        source: 'Peer Relationships Research',
        content: 'Peer acceptance is a critical developmental milestone. Children who are rejected by peers often experience cycles of negative interaction and withdrawal. Interventions include coaching specific skills (initiating conversation, joining play groups, conflict resolution), arranging structured peer activities, and addressing any underlying issues such as social anxiety or aggression.',
    },

    // --- Parent-Child Communication ---
    {
        category: 'communication',
        source: 'Effective Parenting Communication',
        content: 'High-quality parent-child communication involves active listening (reflecting feelings without immediately problem-solving), using open-ended questions, scheduling regular one-on-one time, and avoiding dismissive or minimizing responses. When parents consistently validate children\'s emotions, children develop stronger emotional intelligence and are more willing to disclose problems.',
    },
    {
        category: 'communication',
        source: 'Attachment Theory (Bowlby & Ainsworth)',
        content: 'Secure attachment — formed when a caregiver is consistently responsive and sensitive — provides a safe base for exploration and a buffer against stress. Securely attached children show better emotional regulation, social competence, and academic performance. Attachment security can be improved at any age through responsive, predictable parenting.',
    },

    // --- Emotional Regulation ---
    {
        category: 'emotional_regulation',
        source: 'Emotion Regulation in Children',
        content: 'Emotional regulation is the ability to manage the intensity and duration of emotional responses. Children develop this skill through co-regulation with caregivers first, gradually internalizing strategies. Key strategies include identifying and naming emotions (emotional labeling), deep breathing, taking space, and problem-solving. The prefrontal cortex (responsible for regulation) is not fully mature until the mid-20s.',
    },
    {
        category: 'emotional_regulation',
        source: 'Parenting & Co-Regulation',
        content: 'Parents serve as external regulators for children\'s emotional states. When a parent remains calm during a child\'s emotional outburst, uses a soothing tone, and helps the child label their feelings, they support the development of regulation skills. Punishing emotional expression or escalating in response tends to impair emotional development.',
    },

    // --- Resilience ---
    {
        category: 'resilience',
        source: 'Resilience Research (Masten)',
        content: 'Resilience is the capacity to adapt successfully in the face of adversity. Key protective factors include: at least one stable, caring adult relationship; a sense of self-efficacy and agency; strong problem-solving skills; sense of belonging to a community; and positive beliefs about the future. Resilience is not a fixed trait — it is built through experience and supportive relationships.',
    },
    {
        category: 'resilience',
        source: 'Building Resilience in Children',
        content: 'Parents can build resilience by allowing children to experience manageable challenges and supporting them through frustration rather than eliminating obstacles. Teaching optimistic thinking (e.g., "This is hard but I can figure it out"), maintaining routines, and helping children identify their strengths contribute to resilient coping over time.',
    },

    // --- Parenting Styles ---
    {
        category: 'parenting',
        source: 'Baumrind Parenting Styles Research',
        content: 'Authoritative parenting — high warmth combined with clear, consistent boundaries — is consistently associated with the best child outcomes across cultures: higher self-esteem, better academic performance, lower rates of anxiety and depression, and stronger social competence. Authoritarian (high control, low warmth) and permissive (high warmth, low control) styles are both associated with poorer outcomes in different ways.',
    },
    {
        category: 'parenting',
        source: 'Positive Discipline Framework',
        content: 'Positive discipline focuses on teaching rather than punishing. It involves natural and logical consequences (rather than arbitrary punishment), problem-solving together with the child, and building connection before correction. Children misbehave primarily from discouragement — feeling incapable or unimportant. Encouragement and belonging are the most powerful motivators.',
    },

    // --- School Performance & Academic Stress ---
    {
        category: 'academic',
        source: 'Academic Stress in Children',
        content: 'Academic pressure is a significant stressor for many children. Signs of stress include school refusal, physical complaints before school, declining performance, loss of interest in learning, and increased anxiety around tests. Parents can help by emphasizing effort over grades, maintaining perspective about academic performance, communicating with teachers, and ensuring adequate sleep and leisure time.',
    },
];

async function seedKnowledge() {
    console.log(`[Seed] Starting knowledge base seeding. ${knowledgeBase.length} entries to process.`);

    let successCount = 0;
    let failCount = 0;

    for (const entry of knowledgeBase) {
        try {
            process.stdout.write(`  → Embedding: [${entry.category}] ${entry.source.substring(0, 40)}...`);

            const embedding = await getEmbedding(entry.content);

            const { error } = await supabase.from('knowledge_chunks').insert({
                content: entry.content,
                source: entry.source,
                category: entry.category,
                embedding: embedding as any,
            });

            if (error) throw new Error(error.message);

            console.log(' ✓');
            successCount++;

            // Small delay to avoid hitting rate limits
            await new Promise((r) => setTimeout(r, 500));
        } catch (err) {
            console.log(` ✗ (${(err as Error).message})`);
            failCount++;
        }
    }

    console.log(`\n[Seed] Done. ${successCount} succeeded, ${failCount} failed.`);
}

seedKnowledge().catch(console.error);
