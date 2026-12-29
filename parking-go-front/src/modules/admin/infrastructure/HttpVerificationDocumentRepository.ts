import type { VerificationDocumentRepository } from '../domain/VerificationDocumentRepository';
import { parkingoApi, BACKEND_URL } from '../../../core/api/parkingoApi';
export class HttpVerificationDocumentRepository implements VerificationDocumentRepository {
  async getDocument(fileUrl: string): Promise<Blob> {
    const url = new URL(fileUrl, BACKEND_URL);
    if (url.origin !== new URL(BACKEND_URL).origin || url.search || url.hash || !/^\/uploads\/verification_documents\/[^/]+$/.test(url.pathname)) {
      throw new Error('La dirección del documento no es válida.');
    }
    const response = await parkingoApi.get<Blob>(url.href, { responseType: 'blob' });
    return new Blob([response.data], { type: 'application/pdf' });
  }
}
export const verificationDocumentRepository = new HttpVerificationDocumentRepository();
