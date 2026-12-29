import {test,expect,type Page} from '@playwright/test';
test.use({channel:'chrome'});
async function setup(page:Page,options:{fail?:boolean;external?:boolean}={}){
 let fail=options.fail??false;const requested:{url:string;auth:string|undefined}[]=[];
 await page.addInitScript(()=>{const token='document-test-session';localStorage.setItem('parkingo_token',token);localStorage.setItem('auth-storage',JSON.stringify({state:{user:{id:'reviewer',role:'SUPER_ADMIN',firstName:'Admin',lastName:'Prueba'},token,isAuthenticated:true},version:0}));});
 const fileUrl=options.external?'https://untrusted.invalid/uploads/verification_documents/proof.pdf':'/uploads/verification_documents/proof.pdf';
 await page.route('http://localhost:3001/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/uploads/')){requested.push({url:url.href,auth:route.request().headers().authorization});return route.fulfill(fail?{status:403,json:{message:'No autorizado'}}:{status:200,contentType:'application/pdf',body:'%PDF-1.4\n%%EOF'});}
  return route.fulfill({json:url.pathname==='/api/usuarios'?{data:{users:[{id:'owner',email:'owner@example.com',firstName:'Owner',lastName:'Prueba',ci:'TEST',status:'PENDING_APPROVAL',roleId:'parking-admin',role:{id:'parking-admin',name:'PARKING_ADMIN'},verificationDocuments:[{id:'doc',fileUrl,fileName:'proof.pdf',fileSize:20,mimeType:'application/pdf',status:'PENDING'}]}]}}:[]});
 });
 await page.goto('/dashboard/admin/users');await page.getByRole('button',{name:/Pendientes de Aprobación/}).click();await expect(page.getByTitle('Abrir documento PDF')).toBeVisible();
 return {requested,recover:()=>{fail=false;}};
}
test('PDF se solicita con cabecera Bearer y nunca con credenciales en URL',async({page})=>{
 const s=await setup(page);const [popup]=await Promise.all([page.waitForEvent('popup'),page.getByTitle('Abrir documento PDF').click()]);
 await expect.poll(()=>s.requested.length).toBe(1);expect(s.requested[0].auth).toBe('Bearer document-test-session');expect(new URL(s.requested[0].url).search).toBe('');await popup.close();
});
test('rechazo del documento muestra error y permite reintentar',async({page})=>{
 const s=await setup(page,{fail:true});await page.getByTitle('Abrir documento PDF').click();await expect(page.getByRole('alert')).toContainText('No se pudo abrir');s.recover();await page.getByTitle('Abrir documento PDF').click();await expect.poll(()=>s.requested.length).toBe(2);await expect(page.getByRole('alert')).toHaveCount(0);
});
test('enlace externo no recibe la sesión del administrador',async({page})=>{
 const s=await setup(page,{external:true});let external=0;await page.route('https://untrusted.invalid/**',route=>{external++;return route.abort();});await page.getByTitle('Abrir documento PDF').click();await expect(page.getByRole('alert')).toBeVisible();expect(external).toBe(0);expect(s.requested).toHaveLength(0);
});
