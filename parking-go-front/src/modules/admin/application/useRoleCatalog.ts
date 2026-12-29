import { useQuery } from '@tanstack/react-query';
import { adminRepository } from '../infrastructure/HttpAdminRepository';
export function useRoleCatalog(){return useQuery({queryKey:['admin','role-catalog'],queryFn:async()=>{const [roles,permissions]=await Promise.all([adminRepository.getRoles(),adminRepository.getPermissions()]);return {roles,permissions};},retry:1});}
