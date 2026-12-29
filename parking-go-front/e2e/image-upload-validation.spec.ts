import {test,expect} from '@playwright/test';
import {imageUploadError} from '../src/modules/estacionamientos/domain/imageUploadValidation';
test('formatos admitidos y límite de diez fotos coherentes con backend',()=>{
 const png=new File(['image'],'photo.png',{type:'image/png'}),jpeg=new File(['image'],'photo.JPEG',{type:'image/jpeg'}),webp=new File(['image'],'photo.webp',{type:'image/webp'});
 expect(imageUploadError([png,jpeg,webp],'photos')).toBeNull();expect(imageUploadError(Array(11).fill(png),'photos')).toContain('10');
});
test('SVG, HTML y extensión discordante se rechazan en la selección',()=>{
 for(const file of [new File(['<svg/>'],'drawing.svg',{type:'image/svg+xml'}),new File(['text'],'fake.html',{type:'image/png'}),new File(['text'],'fake.png',{type:'text/plain'})])expect(imageUploadError([file],'photos')).not.toBeNull();
});
test('límites de 5 MB para fotos y 15 MB para fondos, sin archivos vacíos',()=>{
 const medium=new File([new Uint8Array(5*1024*1024+1)],'photo.png',{type:'image/png'}),large=new File([new Uint8Array(15*1024*1024+1)],'plan.png',{type:'image/png'});
 expect(imageUploadError([medium],'photos')).toContain('5 MB');expect(imageUploadError([medium],'background')).toBeNull();expect(imageUploadError([large],'background')).toContain('15 MB');expect(imageUploadError([new File([],'empty.png',{type:'image/png'})],'photos')).not.toBeNull();
});
