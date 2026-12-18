import { Card, CardContent } from "@/components/ui/card";

export default function DashboardLoading() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading dashboard metrics"
    >
      <div className="h-8 w-48 rounded-md bg-muted animate-pulse" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, idx) => (
          <Card key={idx}>
            <CardContent className="py-8 space-y-2">
              <div className="h-3 w-20 rounded bg-muted animate-pulse" />
              <div className="h-8 w-16 rounded bg-muted animate-pulse" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="py-24">
          <div className="h-4 w-1/2 mx-auto rounded bg-muted animate-pulse" />
        </CardContent>
      </Card>
    </div>
  );
}
