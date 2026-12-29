import { parkingoApi } from '../../../core/api/parkingoApi';
import type { TermItem, TermsRepository } from '../domain/TermItem';
export class HttpTermsRepository implements TermsRepository {
 async getTerms():Promise<TermItem[]> {
   const response=await parkingoApi.get<TermItem[]|{data:TermItem[]}>('/configuracion/terminos-condiciones');
   const data=Array.isArray(response.data)?response.data:response.data?.data;
   if(!Array.isArray(data))throw new Error('No se pudo consultar el contenido publicado.');
   return data;
 }
}
export const termsRepository=new HttpTermsRepository();
