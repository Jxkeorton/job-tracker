import { useQuery } from '@tanstack/react-query';
import { userListResponseSchema } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';

/** Everyone in the firm. Office only: the endpoint is closed to workers. */
export function useStaff() {
  const { api } = useAuth();
  return useQuery({
    queryKey: ['users'],
    queryFn: () => api.request('/users', userListResponseSchema),
  });
}
