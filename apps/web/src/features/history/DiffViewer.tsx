import {
  type CurationDiff,
  type RemovalReason,
  toSpotifyOpenUrl
} from '@smart-spotify-curator/shared';
import { Crown, ExternalLink, MinusCircle, PlusCircle, ShieldCheck } from 'lucide-react';

import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { decodeHtmlEntities } from '@/lib/utils';

interface DiffViewerProps {
  diff: CurationDiff;
}

const REMOVAL_LABELS: Readonly<Record<RemovalReason, string>> = {
  artist_limit: 'Artist Cap',
  duplicate: 'Duplicate',
  expired: 'Expired',
  other: 'Removed',
  size_limit: 'Size Limit',
  unsupported_format: 'Unsupported'
};

export function DiffViewer({ diff }: DiffViewerProps) {
  return (
    <div className="border-border bg-surface/60 space-y-4 rounded-xl border p-4">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums">
        <span>
          Tracks:{' '}
          <strong className="text-foreground">
            {diff.stats.current} → {diff.stats.final}
          </strong>{' '}
          / {diff.stats.target} target
        </span>
        <span>{diff.stats.estimatedSpotifyWrites} Spotify writes</span>
      </div>

      {/* Added Tracks */}
      <div className="space-y-2">
        <p className="text-foreground flex items-center gap-1.5 text-xs font-semibold">
          <PlusCircle className="text-primary h-3.5 w-3.5" />
          Added ({diff.added.length})
        </p>

        {diff.added.length === 0 ? (
          <p className="text-muted-foreground text-xs">No tracks added.</p>
        ) : (
          <div className="space-y-2">
            {diff.added.map((track) => {
              const spotifyUrl = toSpotifyOpenUrl(track.uri);
              const trackName = decodeHtmlEntities(track.name);
              const artistName = decodeHtmlEntities(track.artist);
              return (
                <div
                  className="border-border bg-card space-y-1.5 rounded-lg border p-3"
                  key={track.uri}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-foreground truncate text-xs font-semibold">
                          {trackName}
                        </span>
                        <Badge variant={track.reason === 'vip_readd' ? 'warning' : 'default'}>
                          {track.reason === 'vip_readd' ? 'VIP' : 'AI Pick'}
                        </Badge>
                        {track.decisionConfidence !== undefined && (
                          <Badge className="font-mono tabular-nums" variant="success">
                            <ShieldCheck className="h-3 w-3" />
                            {Math.round(track.decisionConfidence * 100)}%
                          </Badge>
                        )}
                      </div>
                      <p className="text-muted-foreground truncate text-[11px]">{artistName}</p>
                    </div>
                    {spotifyUrl && (
                      <Button asChild size="icon-sm" variant="ghost">
                        <a
                          aria-label={`Open ${trackName} in Spotify`}
                          href={spotifyUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                  {track.reasoning && (
                    <p className="text-muted-foreground text-[11px] leading-relaxed">
                      {track.reasoning}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Removed Tracks */}
      <div className="space-y-2">
        <p className="text-foreground flex items-center gap-1.5 text-xs font-semibold">
          <MinusCircle className="text-destructive h-3.5 w-3.5" />
          Removed ({diff.removed.length})
        </p>

        {diff.removed.length === 0 ? (
          <p className="text-muted-foreground text-xs">No tracks removed.</p>
        ) : (
          <div className="space-y-1.5">
            {diff.removed.map((track, idx) => {
              const spotifyUrl = toSpotifyOpenUrl(track.uri);
              const trackName = decodeHtmlEntities(track.name);
              const artistName = decodeHtmlEntities(track.artist);
              return (
                <div
                  className="border-border bg-card/70 flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                  key={`${track.uri}-${idx}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-xs font-medium">{trackName}</p>
                    <p className="text-muted-foreground truncate text-[11px]">{artistName}</p>
                  </div>
                  <Badge variant="destructive">{REMOVAL_LABELS[track.reason]}</Badge>
                  {spotifyUrl && (
                    <Button asChild size="icon-sm" variant="ghost">
                      <a
                        aria-label={`Open ${trackName} in Spotify`}
                        href={spotifyUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Kept VIP */}
      {diff.keptMandatory.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-foreground flex items-center gap-1.5 text-xs font-semibold">
            <Crown className="text-primary h-3.5 w-3.5" />
            Preserved VIP ({diff.keptMandatory.length})
          </p>
          <div className="flex flex-wrap gap-1">
            {diff.keptMandatory.map((vip) => (
              <Badge key={vip.uri} variant="outline">
                {decodeHtmlEntities(vip.name)}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
