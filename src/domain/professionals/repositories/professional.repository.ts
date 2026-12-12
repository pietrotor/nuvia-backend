import { Professional } from '../entities/professional.entity';

export interface CreateProfessionalData {
  name: string;
  // Required (null when empty): a caller that forgets them fails typecheck instead of
  // silently dropping what the owner wrote.
  specialty: string | null;
  bio: string | null;
  isActive?: boolean;
}

export interface UpdateProfessionalData {
  name?: string;
  specialty?: string | null;
  bio?: string | null;
  isActive?: boolean;
  avatarStorageKey?: string | null;
  avatarMimeType?: string | null;
}

export interface ProfessionalRepository {
  create(data: CreateProfessionalData): Promise<Professional>;
  findById(id: string): Promise<Professional | null>;
  findAll(): Promise<Professional[]>;
  update(
    id: string,
    data: UpdateProfessionalData,
  ): Promise<Professional | null>;
  deleteAllUnscoped(): Promise<void>;
}

export const PROFESSIONAL_REPOSITORY = 'ProfessionalRepository';
