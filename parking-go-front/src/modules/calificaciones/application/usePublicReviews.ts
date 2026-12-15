import { useQuery } from '@tanstack/react-query';
import { httpCalificacionRepository } from '../infrastructure/HttpCalificacionRepository';

export const publicReviewKey = (id: string) => ['public-reviews', id] as const;
export function usePublicReviews(id: string) {
  return useQuery({ queryKey: publicReviewKey(id), queryFn: () => httpCalificacionRepository.getPublic(id), staleTime: 30_000, retry: 1 });
}
