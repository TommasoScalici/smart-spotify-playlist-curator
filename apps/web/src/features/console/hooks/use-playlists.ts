import { type PlaylistConfig } from '@smart-spotify-curator/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/use-auth';
import {
  createPlaylistConfig,
  deletePlaylistConfig,
  subscribePlaylists
} from '@/lib/firestore-client';
import { rpcClient } from '@/lib/rpc-client';

interface PlaylistsSubscriptionState {
  error: Error | null;
  loadedUid: null | string;
  playlists: PlaylistConfig[];
}

export function useCreatePlaylistMutation() {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (config: PlaylistConfig) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to add a playlist.');
      }
      await createPlaylistConfig(user.uid, config);
      return config;
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to add playlist.';
      toast.error(message);
    },
    onSuccess: (config) => {
      toast.success(`Added "${config.name}" to Sonic Console`);
    }
  });
}

export function useDeletePlaylistMutation() {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (playlistUri: string) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to remove a playlist.');
      }
      await deletePlaylistConfig(user.uid, playlistUri);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to remove playlist.';
      toast.error(message);
    },
    onSuccess: () => {
      toast.success('Playlist removed from Sonic Console');
    }
  });
}

export function usePlaylists() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setState] = React.useState<PlaylistsSubscriptionState>({
    error: null,
    loadedUid: null,
    playlists: []
  });

  React.useEffect(() => {
    if (!uid) {
      return undefined;
    }

    const unsubscribe = subscribePlaylists(
      uid,
      (items) => {
        setState({
          error: null,
          loadedUid: uid,
          playlists: items
        });
      },
      (err) => {
        setState({
          error: err,
          loadedUid: uid,
          playlists: []
        });
      }
    );

    return () => unsubscribe();
  }, [uid]);

  if (!uid) {
    return { error: null, isLoading: false, playlists: [] as PlaylistConfig[] };
  }

  return {
    error: state.loadedUid === uid ? state.error : null,
    isLoading: state.loadedUid !== uid,
    playlists: state.loadedUid === uid ? state.playlists : []
  };
}

export function useSpotifyUserPlaylists(enabled: boolean) {
  return useQuery({
    enabled,
    queryFn: () => rpcClient.getUserPlaylists(),
    queryKey: ['spotify', 'user-playlists'],
    staleTime: 5 * 60_000
  });
}
