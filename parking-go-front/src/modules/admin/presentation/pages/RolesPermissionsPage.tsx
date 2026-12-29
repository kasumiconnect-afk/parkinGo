import { useRoleCatalog } from '../../application/useRoleCatalog';
import { RolesMatrixTable } from '../components/RolesMatrixTable';
export const RolesPermissionsPage=()=>{
 const query=useRoleCatalog();
 return <div style={{display:'flex',flexDirection:'column',gap:'1.25rem'}}>
   <h2 style={{fontSize:'1.4rem',fontWeight:800,color:'#0f172a'}}>Roles y permisos del sistema</h2>
   <p>El catálogo se muestra en modo consulta. El acceso efectivo se controla por los roles y reglas del servidor; las casillas no conceden ni revocan acceso.</p>
   <p>Los roles personalizados no se habilitan desde esta pantalla. Los roles existentes conservan sus restricciones.</p>
   {query.isError?<div role="alert">No se pudo consultar el catálogo. <button onClick={()=>void query.refetch()}>Reintentar</button></div>:<RolesMatrixTable roles={query.data?.roles??[]} permissions={query.data?.permissions??[]} loading={query.isPending}/>}
 </div>;
};
export default RolesPermissionsPage;
