import {resolveEducationLevelSelection} from '../../src/utils/educationLevel.js';
import type {AssessmentScope} from './assessmentRequest.js';
import {isEducationLevelSelectionEnabled, listEducationLevelAccess} from './educationLevelAccess.js';
import {sessionEducationLevel} from './session.js';
import {requireSupabaseActor, SupabaseActorAuthenticationError} from './supabaseActor.js';

type Request = Parameters<typeof sessionEducationLevel>[0];
type Response = {status: (code: number) => {json: (body: unknown) => unknown}};

export function stageAssessmentsEnabled(): boolean {
  return process.env.EDUCATION_LEVEL_ASSESSMENTS_ENABLED === 'true' && isEducationLevelSelectionEnabled();
}

export async function resolveAssessmentScope(req: Request, res: Response, userId: string): Promise<AssessmentScope | undefined> {
  try {
    const actor = await requireSupabaseActor(userId);
    const levels = await listEducationLevelAccess(actor);
    const {activeLevel} = resolveEducationLevelSelection(levels, sessionEducationLevel(req));
    if (activeLevel) return {actor, level: activeLevel};
    res.status(levels.length ? 409 : 403).json({
      success: false, error: levels.length ? 'Önce kademe seçin.' : 'Bu hesaba kademe erişimi tanımlanmamış.',
    });
  } catch (error) {
    res.status(error instanceof SupabaseActorAuthenticationError ? 401 : 503)
      .json({success: false, error: 'Kademe yetkileri doğrulanamadı.'});
  }
}
