import { supabase } from '../config/supabase';
import type { Tables } from '../types/database';
import { generateJoinCode } from '../utils/joinCode.util';
import { generateReport } from './report.service';

type SurveySession = Tables<'survey_sessions'>;
type Participant = Tables<'participants'>;

// Explicit type for nested query result — avoids `as any`
type SessionWithParticipants = SurveySession & { participants: Participant[] };

interface ParticipantInput {
    name: string;
    age: number;
    gender: string;
    role: 'Parent' | 'Child';
}

interface AnswerInput {
    questionId: string;
    answer: string;
}

/**
 * Initiates a new survey session for the first participant.
 */
export const initiateSurveySession = async (
    participantInput: ParticipantInput
): Promise<{ session: SurveySession; participant: Participant; joinCode: string }> => {
    const joinCode = generateJoinCode();

    const { data: session, error: sessionError } = await supabase
        .from('survey_sessions')
        .insert({ join_code: joinCode, status: 'PENDING' })
        .select()
        .single();

    if (sessionError || !session) {
        console.error('[SurveyService] Supabase error:', JSON.stringify(sessionError, null, 2));
        throw new Error(sessionError?.message || 'Failed to create survey session.');
    }

    const { data: participant, error: participantError } = await supabase
        .from('participants')
        .insert({
            name: participantInput.name,
            age: participantInput.age,
            gender: participantInput.gender,
            role: participantInput.role,
            survey_session_id: session.id,
        })
        .select()
        .single();

    if (participantError || !participant) {
        throw new Error(participantError?.message || 'Failed to create participant.');
    }

    return { session, participant, joinCode };
};

/**
 * Adds a second participant to an existing session using a join code.
 */
export const joinSurveySession = async (
    joinCode: string,
    participantInput: ParticipantInput
): Promise<{ session: SurveySession; participant: Participant }> => {
    const { data: session, error } = await supabase
        .from('survey_sessions')
        .select('*, participants(*)')
        .eq('join_code', joinCode)
        .single();

    if (error || !session) {
        throw new Error('Invalid join code.');
    }

    const participants = (session as SessionWithParticipants).participants;

    if (participants.length >= 2) {
        throw new Error('This survey session is already full.');
    }

    if (participants[0].role === participantInput.role) {
        throw new Error(`This session already has a ${participantInput.role}.`);
    }

    const { data: participant, error: participantError } = await supabase
        .from('participants')
        .insert({
            name: participantInput.name,
            age: participantInput.age,
            gender: participantInput.gender,
            role: participantInput.role,
            survey_session_id: session.id,
        })
        .select()
        .single();

    if (participantError || !participant) {
        throw new Error(participantError?.message || 'Failed to create participant.');
    }

    return { session, participant };
};

/**
 * Saves answers for a participant, marks them complete, and triggers
 * report generation if all participants have now completed the survey.
 */
export const submitAnswers = async (
    sessionId: string,
    participantId: string,
    answers: AnswerInput[]
): Promise<void> => {
    // 1. Insert all answers
    const { error: answersError } = await supabase
        .from('answers')
        .insert(
            answers.map((a) => ({
                question_id: a.questionId,
                answer: a.answer,
                participant_id: participantId,
            }))
        );

    if (answersError) {
        throw new Error(answersError.message);
    }

    // 2. Mark participant as completed
    const { error: updateError } = await supabase
        .from('participants')
        .update({ is_completed: true })
        .eq('id', participantId);

    if (updateError) {
        throw new Error(updateError.message);
    }

    // 3. Re-fetch all participants for this session to check completion
    const { data: allParticipants, error: fetchError } = await supabase
        .from('participants')
        .select('is_completed')
        .eq('survey_session_id', sessionId);

    if (fetchError || !allParticipants) {
        throw new Error('Survey session not found.');
    }

    const allCompleted =
        allParticipants.length === 2 &&
        allParticipants.every((p) => p.is_completed);

    // 4. Trigger background report generation if everyone is done
    if (allCompleted) {
        console.log(`[SurveyService] All participants complete in session ${sessionId}. Triggering report generation.`);
        generateReport(sessionId).catch((err) => {
            console.error(`[SurveyService] Background report generation error for session ${sessionId}:`, err);
        });
    }
};
