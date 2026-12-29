import { useAuthStore } from '../../../store/useAuthStore';
// src/modules/parking-admin/application/useParkingAdminQueries.ts
import { useQuery } from '@tanstack/react-query';
import { parkingAdminRepository } from '../infrastructure/HttpParkingAdminRepository';
import type { ParkingOperator, OperatorPerformanceReport } from '../domain/ParkingOperator';

export const PARKING_ADMIN_KEYS = {
    operators: ['parking-admin', 'operators'] as const,
    operatorReport: (id: string, period: string, branch?: string) =>
        ['parking-admin', 'operator-report', id, period, branch] as const,
};

export const useParkingOperatorsQuery = () => {
    const userId=useAuthStore(state=>state.user?.id);
    return useQuery<ParkingOperator[]>({
        queryKey: [...PARKING_ADMIN_KEYS.operators,userId],
        enabled:Boolean(userId),
        queryFn: () => parkingAdminRepository.getOperators(),
        staleTime: 15000, refetchInterval:30000,
    });
};

export const useOperatorReportQuery = (
    operatorId: string,
    period: 'today' | 'week' | 'month',
    branchId = '',
    enabled = true
) => {
    const userId=useAuthStore(state=>state.user?.id);
    return useQuery<OperatorPerformanceReport>({
        queryKey: [...PARKING_ADMIN_KEYS.operatorReport(operatorId, period, branchId),userId],
        queryFn: () => parkingAdminRepository.getOperatorReport(operatorId, period, branchId),
        enabled: Boolean(operatorId && userId) && enabled,
    });
};
