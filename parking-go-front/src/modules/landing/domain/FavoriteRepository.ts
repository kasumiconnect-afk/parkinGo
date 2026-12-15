export interface FavoriteRepository {
  get(owner: string): readonly string[];
  toggle(owner: string, parkingId: string): void;
  subscribe(listener: () => void): () => void;
}
