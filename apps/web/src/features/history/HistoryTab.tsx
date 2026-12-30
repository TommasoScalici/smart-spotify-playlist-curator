import { type ActivityRun } from '@smart-spotify-curator/shared';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  Trash2
} from 'lucide-react';
import * as React from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/design/ui/alert-dialog';
import { Badge } from '@/design/ui/badge';
import { Button } from '@/design/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design/ui/card';
import { Progress } from '@/design/ui/progress';
import { Skeleton } from '@/design/ui/skeleton';
import { DiffViewer } from '@/features/history/DiffViewer';
import { useDeleteRunMutation } from '@/features/history/hooks/use-runs';
import { formatRelativeTime } from '@/lib/utils';

interface HistoryTabProps {
  error: Error | null;
  isLoading: boolean;
  runs: ActivityRun[];
}

export function HistoryTab({ error, isLoading, runs }: HistoryTabProps) {
  const deleteMutation = useDeleteRunMutation();
  const [expandedRunIds, setExpandedRunIds] = React.useState<Record<string, boolean>>({});

  const toggleRun = (runId: string) => {
    setExpandedRunIds((prev) => ({
      ...prev,
      [runId]: !prev[runId]
    }));
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx}>
            <CardContent className="space-y-3 p-5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-72" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/30 bg-destructive/5">
        <CardContent className="text-destructive p-5 text-sm">
          Unable to load run history: {error.message}
        </CardContent>
      </Card>
    );
  }

  if (runs.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center space-y-2 py-12 text-center">
          <History className="text-muted-foreground h-8 w-8" />
          <p className="text-foreground text-sm font-medium">No curation runs yet</p>
          <p className="text-muted-foreground max-w-sm text-xs">
            Run a Pre-Flight Curation or Quick Cleanup from Overview &amp; Health to see live logs
            and per-track diffs here.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {runs.map((run) => {
        const isExpanded = Boolean(expandedRunIds[run.id]);
        const isRunning = run.state === 'running';
        const isError = run.state === 'error';

        return (
          <Card key={run.id}>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={run.kind === 'quick_cleanup' ? 'secondary' : 'default'}>
                      {run.kind === 'quick_cleanup' ? 'Quick Cleanup' : 'Curation'}
                    </Badge>
                    <Badge variant={isError ? 'destructive' : isRunning ? 'warning' : 'success'}>
                      {isRunning ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isError ? (
                        <AlertCircle className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {run.state}
                    </Badge>
                    <span className="text-muted-foreground font-mono text-xs">
                      {formatRelativeTime(run.createdAt)}
                    </span>
                  </div>

                  <CardTitle className="text-sm">{run.step}</CardTitle>
                  {run.diff && (
                    <CardDescription className="font-mono text-xs tabular-nums">
                      +{run.diff.added.length} added · -{run.diff.removed.length} removed ·{' '}
                      {run.diff.stats.final} final tracks
                    </CardDescription>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {run.diff && (
                    <Button
                      onClick={() => toggleRun(run.id)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide Diff
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          View Diff
                        </>
                      )}
                    </Button>
                  )}

                  {!isRunning && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          aria-label="Delete run log"
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2 className="text-muted-foreground hover:text-destructive h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete this run log?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This permanently deletes the historical run record from Firestore.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            disabled={deleteMutation.isPending}
                            onClick={() => void deleteMutation.mutateAsync(run.id)}
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </div>
            </CardHeader>

            {(isRunning || isError || (isExpanded && run.diff)) && (
              <CardContent className="space-y-3 pt-0">
                {isRunning && (
                  <div className="space-y-1.5">
                    <div className="text-muted-foreground flex justify-between font-mono text-xs tabular-nums">
                      <span>Progress</span>
                      <span>{run.progress}%</span>
                    </div>
                    <Progress value={run.progress} />
                  </div>
                )}

                {isError && run.error && (
                  <div className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-xs">
                    {run.error}
                  </div>
                )}

                {isExpanded && run.diff && <DiffViewer diff={run.diff} />}
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
