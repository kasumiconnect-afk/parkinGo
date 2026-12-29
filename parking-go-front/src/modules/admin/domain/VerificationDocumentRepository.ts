export interface VerificationDocumentRepository {
  getDocument(fileUrl: string): Promise<Blob>;
}
