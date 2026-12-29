import { useMutation } from '@tanstack/react-query';
import { verificationDocumentRepository } from '../infrastructure/HttpVerificationDocumentRepository';
export function useVerificationDocument() {
  const mutation = useMutation({ mutationFn: (fileUrl: string) => verificationDocumentRepository.getDocument(fileUrl), retry: false, gcTime: 0 });
  function openDocument(fileUrl: string) {
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    mutation.mutate(fileUrl, {
      onSuccess: blob => {
        const url = URL.createObjectURL(blob);
        if (popup && !popup.closed) popup.location.replace(url);
        else { const link = document.createElement('a'); link.href = url; link.download = 'documento-verificacion.pdf'; link.click(); }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      onError: () => { popup?.close(); },
    });
  }
  return { openDocument, isPending: mutation.isPending, isError: mutation.isError, fileUrl: mutation.variables };
}
