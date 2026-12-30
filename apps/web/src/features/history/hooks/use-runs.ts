import { type ActivityRun } from '@smart-spotify-curator/shared';
import { useMutation } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/use-auth';
import { deleteRun, subscribeRuns } from '@/lib/firestore-client';

interface RunsSubscriptionState {
  error: Error | null;
  loadedKey: null | string;
  runs: ActivityRun[];
}

export function useDeleteRunMutation() {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (runId: string) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to delete a run log.');
      }
      await deleteRun(user.uid, runId);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to delete run log.';
      toast.error(message);
    },
    onSuccess: () => {
      toast.success('Run log deleted');
    }
  });
}

export function useGlobalRuns() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const targetKey = uid ? `${uid}:global` : null;

  const [state, setState] = React.useState<RunsSubscriptionState>({
    error: null,
    loadedKey: null,
    runs: []
  });

  React.useEffect(() => {
    if (!uid || !targetKey) {
      return undefined;
    }

    const unsubscribe = subscribeRuns(
      uid,
      null,
      (runs) => {
        setState({
          error: null,
          loadedKey: targetKey,
          runs
        });
      },
      (error) => {
        setState({
          error,
          loadedKey: targetKey,
          runs: []
        });
      }
    );

    return () => unsubscribe();
  }, [targetKey, uid]);

  if (!targetKey) {
    return {
      activeRuns: [] as ActivityRun[],
      error: null as Error | null,
      isLoading: false,
      runs: [] as ActivityRun[]
    };
  }

  const isLoaded = state.loadedKey === targetKey;
  const runs = isLoaded ? state.runs : [];
  const activeRuns = runs.filter((run) => run.state === 'running');

  return {
    activeRuns,
    error: isLoaded ? state.error : null,
    isLoading: !isLoaded,
    runs
  };
}

export function usePlaylistRuns(playlistUri: string) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const targetKey = uid && playlistUri ? `${uid}:${playlistUri}` : null;

  const [state, setState] = React.useState<RunsSubscriptionState>({
    error: null,
    loadedKey: null,
    runs: []
  });

  React.useEffect(() => {
    if (!uid || !playlistUri || !targetKey) {
      return undefined;
    }

    const unsubscribe = subscribeRuns(
      uid,
      playlistUri,
      (runs) => {
        setState({
          error: null,
          loadedKey: targetKey,
          runs
        });
      },
      (error) => {
        setState({
          error,
          loadedKey: targetKey,
          runs: []
        });
      }
    );

    return () => unsubscribe();
  }, [playlistUri, targetKey, uid]);

  if (!targetKey) {
    return {
      activeRun: null as ActivityRun | null,
      error: null as Error | null,
      isLoading: false,
      runs: [] as ActivityRun[]
    };
  }

  const isLoaded = state.loadedKey === targetKey;
  const runs = isLoaded ? state.runs : [];
  const activeRun = runs.find((run) => run.state === 'running') ?? null;

  return {
    activeRun,
    error: isLoaded ? state.error : null,
    isLoading: !isLoaded,
    runs
  };
}
