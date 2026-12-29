import { Link } from 'react-router';
import { useTermsQuery } from '../hooks/useTermsQuery';
import { PARKINGO_CONTACT_LINK } from '../../../landing/domain/contact';
export function PublishedPolicyPage({privacy=false}:{privacy?:boolean}){
 const query=useTermsQuery();const items=(query.data??[]).filter(item=>item.isActive!==false&&(!privacy||/privacidad|protecci[oó]n de datos/i.test(item.title)));
 return <main style={{maxWidth:850,margin:'40px auto',padding:24,background:'#FFFFFF',color:'#17211B',borderRadius:12}}>
  <Link to="/auth?mode=login">Volver a acceso</Link><h1>{privacy?'Política de privacidad':'Términos y condiciones'}</h1>
  {query.isPending?<p role="status">Consultando contenido publicado…</p>:query.isError?<div role="alert">No se pudo consultar el contenido. <button onClick={()=>void query.refetch()}>Reintentar</button></div>:!items.length?<p role="status">No hay un documento de {privacy?'privacidad':'términos'} publicado. <a href={PARKINGO_CONTACT_LINK}>Contactar a ParkinGo</a>.</p>:items.map(item=><section key={item.id}><h2>{item.title}</h2><p style={{whiteSpace:'pre-wrap'}}>{item.content}</p></section>)}
 </main>;
}
