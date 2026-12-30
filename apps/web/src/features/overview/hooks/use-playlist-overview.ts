import { type ApplyCurationRequest } from '@smart-spotify-curator/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { rpcClient } from '@/lib/rpc-client';

export function useApplyCurationMutation(playlistUri: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ApplyCurationRequest) => rpcClient.applyCuration(input),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to apply curation.';
      toast.error(message);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['playlist-overview', playlistUri] });
      toast.success(
        `Curation applied (+${res.diff.added.length} / -${res.diff.removed.length} tracks)`
      );
    }
  });
}

export function usePlaylistOverview(playlistUri: string) {
  return useQuery({
    enabled: Boolean(playlistUri),
    queryFn: () => rpcClient.getPlaylistOverview({ playlistId: playlistUri }),
    queryKey: ['playlist-overview', playlistUri],
    staleTime: 2 * 60_000
  });
}

export function useQuickCleanupMutation(playlistUri: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => rpcClient.quickCleanup({ playlistId: playlistUri }),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Quick cleanup failed.';
      toast.error(message);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['playlist-overview', playlistUri] });
      toast.success(`Quick Cleanup completed (-${res.diff.removed.length} tracks removed)`);
    }
  });
}

export function useSimulateCurationMutation(playlistUri: string) {
  return useMutation({
    mutationFn: () => rpcClient.simulateCuration({ playlistId: playlistUri }),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to simulate curation.';
      toast.error(message);
    }
  });
}
