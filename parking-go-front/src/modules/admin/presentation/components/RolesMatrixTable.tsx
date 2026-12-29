// src/modules/admin/presentation/components/RolesMatrixTable.tsx

import type { PermissionItem, RoleWithPermissions } from '../../domain/RolePermission';

interface RolesMatrixTableProps {
    roles: RoleWithPermissions[];
    permissions: PermissionItem[];
    loading?: boolean;

}

export const RolesMatrixTable = ({ roles, permissions, loading }: RolesMatrixTableProps) => {
    const displayPermissions=permissions;
    const assignedMap: Record<string,string[]> = Object.fromEntries(roles.map(role=>[role.id,(role.permissions??[]).map(item=>item.id)]));
    if (loading) {
        return (
            <div style={{ background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '2rem', textAlign: 'center' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '1.5rem', color: '#006D36', marginBottom: '0.5rem' }}></i>
                <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Cargando matriz de roles y permisos...</p>
            </div>
        );
    }

    return (
        <div style={{ background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.78rem' }}>
                    <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                            <th style={{ padding: '0.85rem 1.25rem', minWidth: '220px' }}>PERMISO / ACCESO</th>
                            {roles.map((role) => (
                                <th key={role.id} style={{ padding: '0.85rem 0.75rem', textAlign: 'center', minWidth: '120px' }}>
                                    <div style={{ fontWeight: 700, color: role.name === 'SUPER_ADMIN' ? '#7e22ce' : '#0f172a' }}>
                                        {role.name}
                                    </div>

                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>{!permissions.length && <tr><td colSpan={roles.length+1} style={{padding:20}}>No hay permisos registrados.</td></tr>}
                        {displayPermissions.map((perm) => (
                            <tr
                                key={perm.id}
                                style={{
                                    borderBottom: '1px solid #f1f5f9',
                                    transition: 'background 0.15s ease',
                                }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                            >
                                {/* Nombre del Permiso */}
                                <td style={{ padding: '0.75rem 1.25rem' }}>
                                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{perm.name}</div>
                                    <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                        {perm.description || 'Privilegio de ejecución del sistema'}
                                    </div>
                                </td>

                                {/* Columnas de Roles */}
                                {roles.map((role) => {

                                    const isAssigned =
                                        assignedMap[role.id]?.includes(perm.id);

                                    return (
                                        <td key={role.id} style={{ padding: '0.75rem 0.75rem', textAlign: 'center' }}>
                                            <input
                                                type="checkbox"
                                                checked={!!isAssigned}
                                                disabled
                                                readOnly
                                                style={{
                                                    cursor: 'not-allowed',
                                                    accentColor: '#006D36',
                                                    width: '16px',
                                                    height: '16px',
                                                }}
                                                title="Catálogo de permisos en consulta"
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Footer Informativo */}
            <div style={{ padding: '0.75rem 1.25rem', background: '#f8fafc', borderTop: '1px solid #e2e8f0', fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>Consulta del catálogo real. Las autorizaciones efectivas se controlan por los roles del sistema.</span>
                <span style={{ color: '#006D36', fontWeight: 600 }}>RBAC Protegido con JWT & RolesGuard</span>
            </div>
        </div>
    );
};
