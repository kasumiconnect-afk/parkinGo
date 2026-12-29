import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "../../../store/useAuthStore";
import { operatorParkingRepository } from "../infrastructure/HttpOperatorParkingRepository";

export function useOperatorParking(polling = false) {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ["operator-parking", userId],
    queryFn: () => operatorParkingRepository.getAssignedParking(),
    enabled: Boolean(userId),
    staleTime: 0,
    refetchInterval: polling ? 15000 : false,
    refetchOnWindowFocus: "always",
    retry: 1,
  });
}
