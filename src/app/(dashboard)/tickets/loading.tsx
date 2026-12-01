import { Card, CardContent } from "@/components/ui/card";

export default function TicketsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tickets">
      <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
      <Card>
        <CardContent className="py-12 space-y-3">
          <div className="h-4 w-full rounded bg-muted animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-muted animate-pulse" />
          <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
        </CardContent>
      </Card>
    </div>
  );
}
