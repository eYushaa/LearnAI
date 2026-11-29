"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/client";

export function ProgressCharts({
  hasActivity,
  weeklyData,
  skillData,
  exerciseAccuracy,
}: {
  hasActivity: boolean;
  weeklyData: { label: string; minutes: number }[];
  skillData: { name: string; accuracy: number }[];
  exerciseAccuracy: number | null;
}) {
  const { t } = useI18n();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t.progress.charts.weeklyTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          {!hasActivity ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{t.progress.charts.weeklyEmpty}</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`${val ?? 0} ${t.progress.charts.minutesUnit}`, ""]}
                  />
                  <Bar dataKey="minutes" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{t.progress.charts.skillsTitle}</CardTitle>
          {exerciseAccuracy !== null && (
            <Badge variant="accent">
              {t.progress.kpis.accuracy}: %{exerciseAccuracy}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {skillData.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{t.progress.charts.skillsEmpty}</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`%${val ?? 0}`, ""]}
                  />
                  <Bar dataKey="accuracy" fill="var(--success)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
