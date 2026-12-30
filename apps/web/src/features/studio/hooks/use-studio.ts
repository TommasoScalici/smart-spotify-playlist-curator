import {
  type BlacklistEntry,
  type PlaylistConfig,
  type SearchType,
  type SuggestReferenceArtistsRequest
} from '@smart-spotify-curator/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/use-auth';
import {
  addBlacklistEntry,
  removeBlacklistEntry,
  subscribeBlacklist,
  updatePlaylistConfig
} from '@/lib/firestore-client';
import { rpcClient } from '@/lib/rpc-client';

interface BlacklistSubscriptionState {
  entries: BlacklistEntry[];
  error: Error | null;
  loadedKey: null | string;
}

export function useAddBlacklistMutation(playlistUri: string) {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (entry: { artist: string; imageUrl?: string; name: string; uri: string }) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to update blacklist.');
      }
      await addBlacklistEntry(user.uid, playlistUri, entry);
      return entry;
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to blacklist track.';
      toast.error(message);
    },
    onSuccess: (entry) => {
      toast.success(`"${entry.name}" added to blacklist`);
    }
  });
}

export function useBlacklist(playlistUri: string) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const targetKey = uid && playlistUri ? `${uid}:${playlistUri}` : null;

  const [state, setState] = React.useState<BlacklistSubscriptionState>({
    entries: [],
    error: null,
    loadedKey: null
  });

  React.useEffect(() => {
    if (!uid || !playlistUri || !targetKey) {
      return undefined;
    }

    const unsubscribe = subscribeBlacklist(
      uid,
      playlistUri,
      (entries) => {
        setState({
          entries,
          error: null,
          loadedKey: targetKey
        });
      },
      (error) => {
        setState({
          entries: [],
          error,
          loadedKey: targetKey
        });
      }
    );

    return () => unsubscribe();
  }, [playlistUri, targetKey, uid]);

  if (!targetKey) {
    return {
      entries: [] as BlacklistEntry[],
      error: null as Error | null,
      isLoading: false
    };
  }

  const isLoaded = state.loadedKey === targetKey;
  return {
    entries: isLoaded ? state.entries : [],
    error: isLoaded ? state.error : null,
    isLoading: !isLoaded
  };
}

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, value]);

  return debounced;
}

export function useRemoveBlacklistMutation(playlistUri: string) {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (trackUri: string) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to update blacklist.');
      }
      await removeBlacklistEntry(user.uid, playlistUri, trackUri);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to remove blacklist entry.';
      toast.error(message);
    },
    onSuccess: () => {
      toast.success('Removed from blacklist');
    }
  });
}

export function useSpotifySearch(query: string, type: SearchType) {
  const debounced = useDebouncedValue(query.trim(), 300);

  return useQuery({
    enabled: debounced.length >= 2,
    queryFn: () =>
      rpcClient.searchSpotify({
        limit: 8,
        query: debounced,
        type
      }),
    queryKey: ['spotify-search', type, debounced],
    staleTime: 60_000
  });
}

export function useSuggestArtistsMutation() {
  return useMutation({
    mutationFn: (input: SuggestReferenceArtistsRequest) => rpcClient.suggestReferenceArtists(input),
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to suggest artists.';
      toast.error(message);
    }
  });
}

export function useUpdatePlaylistMutation() {
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (config: PlaylistConfig) => {
      if (!user?.uid) {
        throw new Error('Must be signed in to save studio settings.');
      }
      await updatePlaylistConfig(user.uid, config);
      return config;
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : 'Failed to save studio settings.';
      toast.error(message);
    },
    onSuccess: () => {
      toast.success('Studio settings saved');
    }
  });
}
