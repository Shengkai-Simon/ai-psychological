import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

/**
 * Converts a text string into a 3072-dimensional embedding vector
 * using Google's gemini-embedding-2-preview model.
 */
export const getEmbedding = async (text: string): Promise<number[]> => {
    const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2-preview' });
    const result = await model.embedContent(text);
    return result.embedding.values;
};
