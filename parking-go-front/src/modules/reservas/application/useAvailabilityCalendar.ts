import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "../../../store/useAuthStore";
import { availabilityRepository } from "../infrastructure/HttpAvailabilityRepository";
import { validCalendarDate } from "../domain/availabilityCalendar";
export function useAvailabilityCalendar(
  parkingId: string | undefined,
  date: string,
) {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ["reservas", "calendario", userId, parkingId, date],
    queryFn: () => availabilityRepository.getCalendar(parkingId!, date),
    enabled: Boolean(userId && parkingId && validCalendarDate(date)),
    staleTime: 15000,
    refetchInterval: 15000,
    refetchOnWindowFocus: "always",
    retry: 1,
    gcTime: 0,
  });
}
