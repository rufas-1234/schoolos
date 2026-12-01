"use client";

import { useMemo } from "react";
import { AdminActionDialog } from "@/components/admin-data-table";
import {
  createDataTableColumnHelper,
  DataTable,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import type { schoolClubs } from "@/db/schema";
import { ClubForm } from "./club-forms";

type ClubRecord = typeof schoolClubs.$inferSelect;
type ClubOverviewRow = {
  record: ClubRecord;
  name: string;
  code: string;
  category: string;
  advisor: string;
  members: number;
  meeting: string;
  status: string;
};
type Option = { id: number; label: string };
type CategoryOption = { value: string; label: string };

const column = createDataTableColumnHelper<ClubOverviewRow>();

export function ClubOverviewTable({
  rows,
  branches,
  staff,
  categories,
}: {
  rows: ClubOverviewRow[];
  branches: Option[];
  staff: Option[];
  categories: CategoryOption[];
}) {
  const columns = useMemo(
    () =>
      column.columns([
        column.accessor((club) => `${club.name} ${club.code}`, {
          id: "club",
          header: "Club",
          cell: ({ row }) => (
            <div>
              <p className="font-semibold text-slate-900">{row.original.name}</p>
              <p className="text-xs text-slate-500">{row.original.code}</p>
            </div>
          ),
        }),
        column.accessor("category", { header: "Category" }),
        column.accessor("advisor", { header: "Advisor" }),
        column.accessor("members", {
          header: "Students",
          cell: ({ getValue }) => getValue().toLocaleString(),
        }),
        column.accessor("meeting", { header: "Meeting details" }),
        column.accessor("status", {
          header: "Status",
          cell: ({ getValue }) => <Badge variant="outline">{getValue()}</Badge>,
        }),
        column.display({
          id: "actions",
          header: "Actions",
          enableHiding: false,
          cell: ({ row }) => (
            <AdminActionDialog label="Edit" title={`Edit ${row.original.name}`}>
              <div className="p-5">
                <ClubForm
                  branches={branches}
                  staff={staff}
                  categories={categories}
                  club={row.original.record}
                />
              </div>
            </AdminActionDialog>
          ),
        }),
      ]),
    [branches, categories, staff],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      searchKey="club"
      searchPlaceholder="Search clubs by name or code..."
      emptyMessage="No clubs yet. Create a club to begin."
      pageSize={5}
    />
  );
}
