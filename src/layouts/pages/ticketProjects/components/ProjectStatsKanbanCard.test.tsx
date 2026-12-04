import { fireEvent, render, screen } from "@testing-library/react";
import { ProjectTypes } from "api/generated";
import { describe, expect, it, vi } from "vitest";
import type { StatsBoardItem } from "../types";
import ProjectStatsKanbanCard from "./ProjectStatsKanbanCard";

const kalemItem: StatsBoardItem = {
  kind: "kalem",
  id: "task-1",
  projectId: "project-1",
  customerName: "Armada",
  projectDescription: "Armada - armadaya proje ekliyorum",
  modules: [],
  employees: [],
  taskId: 12,
  kalemName: "New Task",
  projectStatus: ProjectTypes.NUMBER_1,
  taskChecklist: {
    systemAccess: 4,
    conceptualApproval: 2,
    uatTestScenarios: null,
    masterDataTemplate: 1,
    authorization: 3,
    integration: null,
    isSchemaMigrated: 4,
    isMasterDataMigratedFromLegacySystem: null,
  },
};

const projectItem: StatsBoardItem = {
  kind: "project",
  id: "project-1",
  projectId: "project-1",
  customerName: "Armada",
  projectDescription: "armadaya proje ekliyorum",
  modules: [],
  employees: [],
};

describe("ProjectStatsKanbanCard checklist", () => {
  it("shows Canlı Tarih Girilmedi next to modules when liveDate is missing", () => {
    render(
      <ProjectStatsKanbanCard
        item={{ ...kalemItem, modules: ["EC", "ONB"], liveDate: null }}
        cardBorderClass="border-l-slate-400"
        isExpanded={false}
        onToggleExpand={vi.fn()}
      />,
    );

    expect(screen.getByText("EC, ONB")).toBeInTheDocument();
    expect(screen.getByText("Canlı Tarih Girilmedi")).toBeInTheDocument();
  });

  it("shows formatted liveDate next to modules when present", () => {
    render(
      <ProjectStatsKanbanCard
        item={{ ...kalemItem, modules: ["EC"], liveDate: "2026-11-13T00:00:00" }}
        cardBorderClass="border-l-slate-400"
        isExpanded={false}
        onToggleExpand={vi.fn()}
      />,
    );

    expect(screen.getByText("EC")).toBeInTheDocument();
    expect(screen.getByText("13.11.2026")).toBeInTheDocument();
    expect(screen.queryByText("Canlı Tarih Girilmedi")).not.toBeInTheDocument();
  });

  it("hides task questions until the card is expanded", () => {
    const handleToggleExpand = vi.fn();

    render(
      <ProjectStatsKanbanCard
        item={kalemItem}
        cardBorderClass="border-l-slate-400"
        isExpanded={false}
        onToggleExpand={handleToggleExpand}
      />,
    );

    expect(screen.queryByText("Sisteme giriş sağlandı mı?")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /kartını genişlet/i }));
    expect(handleToggleExpand).toHaveBeenCalledWith("task-1");
  });

  it("shows the bound task questions and answers when expanded", () => {
    render(
      <ProjectStatsKanbanCard
        item={kalemItem}
        cardBorderClass="border-l-slate-400"
        isExpanded
        onToggleExpand={vi.fn()}
      />,
    );

    expect(screen.getByText("Sisteme giriş sağlandı mı?")).toBeInTheDocument();
    expect(screen.getByText("Tamamlandı")).toBeInTheDocument();
    expect(screen.getByText("Kavramsal onay alındı mı?")).toBeInTheDocument();
    expect(screen.getByText("Danışmanda Devam Ediyor")).toBeInTheDocument();
    expect(screen.getByText("UAT test senaryoları müşteriye atıldı mı?")).toBeInTheDocument();
    expect(screen.getByText("Ana veri format müşteriye atıldı mı?")).toBeInTheDocument();
    expect(screen.getByText("Başlanmadı")).toBeInTheDocument();
    expect(screen.getByText("Yetkilendirme")).toBeInTheDocument();
    expect(screen.getByText("Müşteride Devam Ediyor")).toBeInTheDocument();
    expect(screen.getByText("Entegrasyon çalışmaları")).toBeInTheDocument();
    expect(screen.getAllByText("Seçilmedi")).toHaveLength(2);
    expect(screen.queryByText("Şema taşındı mı?")).not.toBeInTheDocument();
    expect(screen.queryByText("Ana veri eski sistemden mi taşındı?")).not.toBeInTheDocument();
  });

  it("shows schema and legacy master data answers under integration when only ECP is selected", () => {
    render(
      <ProjectStatsKanbanCard
        item={{ ...kalemItem, modules: ["ECP"] }}
        cardBorderClass="border-l-slate-400"
        isExpanded
        onToggleExpand={vi.fn()}
      />,
    );

    const integration = screen.getByText("Entegrasyon çalışmaları");
    const schema = screen.getByText("Şema taşındı mı?");
    const legacy = screen.getByText("Ana veri eski sistemden mi taşındı?");
    expect(integration.compareDocumentPosition(schema) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(schema.compareDocumentPosition(legacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText("Tamamlandı")).toHaveLength(2);
    expect(screen.getAllByText("Seçilmedi")).toHaveLength(3);
  });

  it("hides schema and legacy master data answers when ECP is not the only module", () => {
    render(
      <ProjectStatsKanbanCard
        item={{ ...kalemItem, modules: ["ECP", "ONB"] }}
        cardBorderClass="border-l-slate-400"
        isExpanded
        onToggleExpand={vi.fn()}
      />,
    );

    expect(screen.queryByText("Şema taşındı mı?")).not.toBeInTheDocument();
    expect(screen.queryByText("Ana veri eski sistemden mi taşındı?")).not.toBeInTheDocument();
  });

  it("does not show task questions on a project card that has no kalem", () => {
    render(
      <ProjectStatsKanbanCard
        item={projectItem}
        cardBorderClass="border-l-slate-400"
        isExpanded
        onToggleExpand={vi.fn()}
      />,
    );

    expect(screen.queryByText("Sisteme giriş sağlandı mı?")).not.toBeInTheDocument();
  });
});
