"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  Upload,
  FileSpreadsheet,
  ClipboardPaste,
  Shuffle,
  Scale,
  Plus,
  Trash2,
  Lock,
  Unlock,
  GripVertical,
  Users,
  RotateCcw,
  Check,
  X,
  Download,
  FileImage,
  Copy,
} from "lucide-react";
import { Group, Participant, TournamentData } from "@/types/tournament";
import {
  distributeParticipantsToGroups,
  formatParticipantName,
  getGroupDefaultName,
  makeId,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";
import {
  downloadRosterTemplate,
  exportGroupedRosterExcel,
  exportGroupedRosterPng,
  formatGroupedRosterLineText,
  parseLineTextRoster,
  parseRosterSpreadsheet,
} from "@/lib/export-utils";

interface RosterAndGroupsPanelProps {
  data: TournamentData;
  canEdit: boolean;
  canExport?: boolean;
  onChange: (next: TournamentData) => void;
}

function DraggablePlayerCard({
  participant,
  mode,
  canEdit,
  groups,
  currentGroupId,
  onToggleLock,
  onRemove,
  onMoveToGroup,
}: {
  participant: Participant;
  mode: "singles" | "doubles";
  canEdit: boolean;
  groups: Group[];
  currentGroupId: string | null;
  onToggleLock: (id: string) => void;
  onRemove: (id: string) => void;
  onMoveToGroup: (participantId: string, targetGroupId: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: participant.id,
    disabled: !canEdit,
  });

  const style: React.CSSProperties | undefined = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center justify-between gap-2 rounded border bg-surface-container-low px-3 py-2 transition ${
        isDragging
          ? "opacity-40 ring-2 ring-primary"
          : "border-outline-variant hover:border-outline"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {canEdit && (
          <button
            type="button"
            {...listeners}
            {...attributes}
            title="拖曳移動組別"
            className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-on-surface touch-none"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {participant.seed && (
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container">
                #{participant.seed}
              </span>
            )}
            <span className="font-semibold text-sm text-on-surface truncate">
              {formatParticipantName(participant, mode)}
            </span>
          </div>
          {(participant.rating || participant.club) && (
            <div className="flex items-center gap-2 text-[11px] text-on-surface-variant mt-0.5 tabular-nums">
              {participant.rating ? <span>積分 {participant.rating}</span> : null}
              {participant.club ? <span className="truncate">{participant.club}</span> : null}
            </div>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="flex items-center gap-1 shrink-0">
          <select
            aria-label="快速切換組別"
            value={currentGroupId ?? "__unassigned__"}
            onChange={(e) =>
              onMoveToGroup(
                participant.id,
                e.target.value === "__unassigned__" ? null : e.target.value
              )
            }
            className="text-[11px] rounded-sm border border-outline-variant bg-surface-container-lowest px-1.5 py-1 text-on-surface max-w-[74px]"
          >
            <option value="__unassigned__">待分</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}組
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onToggleLock(participant.id)}
            title={participant.locked ? "已鎖定（抽籤時不移動）" : "鎖定於目前組別"}
            className={`p-1 rounded-sm transition ${
              participant.locked
                ? "text-secondary bg-secondary-container"
                : "text-on-surface-variant/50 hover:text-on-surface hover:bg-surface-container"
            }`}
          >
            {participant.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onRemove(participant.id)}
            title="刪除選手"
            className="p-1 rounded-sm text-on-surface-variant/50 hover:text-error hover:bg-error-container transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function DroppableZone({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`${className ?? ""} transition ${
        isOver ? "ring-2 ring-primary bg-surface-container-high/70" : ""
      }`}
    >
      {children}
    </div>
  );
}

export function RosterAndGroupsPanel({
  data,
  canEdit,
  canExport = false,
  onChange,
}: RosterAndGroupsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [nameInput, setNameInput] = useState("");
  const [partnerInput, setPartnerInput] = useState("");
  const [ratingInput, setRatingInput] = useState("");
  const [clubInput, setClubInput] = useState("");
  const [seedInput, setSeedInput] = useState("");

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [copiedGroupsText, setCopiedGroupsText] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } })
  );

  const participantMap = useMemo(
    () => new Map(data.participants.map((p) => [p.id, p])),
    [data.participants]
  );

  const assignedIds = useMemo(() => {
    const s = new Set<string>();
    for (const g of data.groups) {
      for (const id of g.participantIds) s.add(id);
    }
    return s;
  }, [data.groups]);

  const unassignedParticipants = useMemo(
    () => data.participants.filter((p) => !assignedIds.has(p.id)),
    [data.participants, assignedIds]
  );

  const commitChange = (nextParticipants: Participant[], nextGroups: Group[]) => {
    const nextRR = syncRoundRobinMatches(nextGroups, data.roundRobinMatches);
    onChange({
      ...data,
      participants: nextParticipants,
      groups: nextGroups,
      roundRobinMatches: nextRR,
    });
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !nameInput.trim()) return;
    const newP: Participant = {
      id: makeId("p"),
      name: nameInput.trim(),
      partnerName:
        data.settings.mode === "doubles" && partnerInput.trim()
          ? partnerInput.trim()
          : undefined,
      rating: ratingInput ? Number(ratingInput) : undefined,
      club: clubInput.trim() || undefined,
      seed: seedInput ? Number(seedInput) : undefined,
    };
    commitChange([...data.participants, newP], data.groups);
    setNameInput("");
    setPartnerInput("");
    setRatingInput("");
    setClubInput("");
    setSeedInput("");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canEdit) return;
    try {
      const imported = await parseRosterSpreadsheet(file, data.settings.mode);
      if (imported.length === 0) {
        setImportNotice("未偵測到有效選手名單，請確認檔案格式。");
      } else {
        commitChange([...data.participants, ...imported], data.groups);
        setImportNotice(`成功匯入 ${imported.length} 筆選手資料至待分配池！`);
      }
    } catch {
      setImportNotice("解析檔案失敗，請確認為有效的 .xlsx / .csv 檔案。");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePasteImport = () => {
    if (!canEdit) return;
    const imported = parseLineTextRoster(pasteText, data.settings.mode);
    if (imported.length === 0) return;
    commitChange([...data.participants, ...imported], data.groups);
    setPasteText("");
    setShowPasteModal(false);
    setImportNotice(`成功從文字匯入 ${imported.length} 筆選手資料！`);
  };

  const moveParticipantToGroup = (participantId: string, targetGroupId: string | null) => {
    if (!canEdit) return;
    const nextGroups = data.groups.map((g) => {
      const filtered = g.participantIds.filter((id) => id !== participantId);
      if (g.id === targetGroupId) {
        return { ...g, participantIds: [...filtered, participantId], manualOrder: undefined };
      }
      return filtered.length !== g.participantIds.length
        ? { ...g, participantIds: filtered, manualOrder: undefined }
        : g;
    });
    commitChange(data.participants, nextGroups);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || !canEdit) return;
    const participantId = String(active.id);
    const overId = String(over.id);
    if (overId === "zone_unassigned") {
      moveParticipantToGroup(participantId, null);
    } else if (overId.startsWith("zone_group_")) {
      const targetGroupId = overId.replace("zone_group_", "");
      moveParticipantToGroup(participantId, targetGroupId);
    }
  };

  const handleToggleLock = (id: string) => {
    if (!canEdit) return;
    const nextP = data.participants.map((p) =>
      p.id === id ? { ...p, locked: !p.locked } : p
    );
    commitChange(nextP, data.groups);
  };

  const handleRemoveParticipant = (id: string) => {
    if (!canEdit) return;
    const nextP = data.participants.filter((p) => p.id !== id);
    const nextG = data.groups.map((g) => ({
      ...g,
      participantIds: g.participantIds.filter((pid) => pid !== id),
      manualOrder: g.manualOrder?.filter((pid) => pid !== id),
    }));
    commitChange(nextP, nextG);
  };

  const handleAutoDistribute = (strategy: "random" | "snake") => {
    if (!canEdit || data.participants.length === 0) return;
    if (
      assignedIds.size > 0 &&
      !window.confirm(
        `目前已有 ${assignedIds.size} 位選手分組，確定要重新執行「${
          strategy === "random" ? "隨機抽籤" : "蛇形平衡分組"
        }」嗎？（已鎖定選手會維持原組，且可按上方「復原」還原）`
      )
    ) {
      return;
    }
    const nextGroups = distributeParticipantsToGroups(
      data.participants,
      data.groups,
      strategy
    );
    commitChange(data.participants, nextGroups);
    setImportNotice(
      strategy === "random"
        ? "已完成隨機抽籤分組（已鎖定選手維持原組）！"
        : "已依種子／積分完成蛇形平衡分組！"
    );
  };

  const handleResetGroups = () => {
    if (!canEdit) return;
    if (
      assignedIds.size > 0 &&
      !window.confirm("確定要將所有已分組選手移回待分配名單嗎？（可按上方「復原」還原）")
    ) {
      return;
    }
    const nextGroups = data.groups.map((g) => ({
      ...g,
      participantIds: [],
      manualOrder: undefined,
    }));
    commitChange(data.participants, nextGroups);
  };

  const handleAddGroup = () => {
    if (!canEdit || data.groups.length >= 16) return;
    const idx = data.groups.length;
    const newGroup: Group = {
      id: makeId("grp"),
      name: getGroupDefaultName(idx, data.settings.groupNamingStyle),
      participantIds: [],
    };
    commitChange(data.participants, [...data.groups, newGroup]);
  };

  const handleRemoveGroup = (groupId: string) => {
    if (!canEdit || data.groups.length <= 1) return;
    const nextGroups = data.groups.filter((g) => g.id !== groupId);
    commitChange(data.participants, nextGroups);
  };

  const handleChangeNamingStyle = (style: "chinese" | "alpha") => {
    if (!canEdit) return;
    const nextGroups = data.groups.map((g, idx) => ({
      ...g,
      name: getGroupDefaultName(idx, style),
    }));
    onChange({
      ...data,
      settings: { ...data.settings, groupNamingStyle: style },
      groups: nextGroups,
    });
  };

  const saveGroupRename = (groupId: string) => {
    if (!editingGroupName.trim()) {
      setEditingGroupId(null);
      return;
    }
    const nextGroups = data.groups.map((g) =>
      g.id === groupId ? { ...g, name: editingGroupName.trim() } : g
    );
    onChange({ ...data, groups: nextGroups });
    setEditingGroupId(null);
  };

  const handleCopyGroupedLineText = async () => {
    const text = formatGroupedRosterLineText(data);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedGroupsText(true);
      setImportNotice("已複製選手分組名單文字，可直接貼上至 LINE 群組！");
      setTimeout(() => setCopiedGroupsText(false), 2000);
    } catch {
      alert(text);
    }
  };

  const activeDragParticipant = activeDragId ? participantMap.get(activeDragId) : null;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-3.5 sm:p-5 paper-shadow space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-on-surface flex items-center gap-2">
              <Users className="w-5 h-5 text-primary shrink-0" />
              選手名單匯入與視覺化拖曳分組
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums leading-relaxed">
              目前共 <strong className="text-on-surface">{data.participants.length}</strong>{" "}
              {data.settings.mode === "doubles" ? "組雙打" : "位選手"}，分為{" "}
              <strong className="text-on-surface">{data.groups.length}</strong> 組。
              {canEdit
                ? "可直接拖曳選手卡片跨組微調，或使用一鍵隨機／蛇形平衡抽籤。"
                : "（目前為檢視模式，解鎖編輯後即可調整）"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canExport && data.participants.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => exportGroupedRosterExcel(data)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface text-xs font-semibold hover:border-primary transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-primary shrink-0" />
                  匯出分組名單 Excel
                </button>
                <button
                  type="button"
                  onClick={() => exportGroupedRosterPng(data)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface text-xs font-semibold hover:border-primary transition-colors whitespace-nowrap shrink-0"
                >
                  <FileImage className="w-3.5 h-3.5 text-secondary shrink-0" />
                  匯出分組圖 PNG
                </button>
                <button
                  type="button"
                  onClick={handleCopyGroupedLineText}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface text-xs font-semibold hover:border-primary transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedGroupsText ? (
                    <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-tertiary shrink-0" />
                  )}
                  {copiedGroupsText ? "已複製分組文字" : "複製 LINE 分組名單"}
                </button>
              </>
            )}

            {canEdit && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-9 rounded bg-primary text-on-primary text-xs font-bold hover:bg-primary-container transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  上傳 Excel / CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadRosterTemplate(data.settings.mode)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface text-xs font-semibold hover:bg-surface-container-high transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-tertiary shrink-0" />
                  下載名單範本
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasteModal(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-9 rounded border border-tertiary/40 bg-success-container text-on-success-container text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                  LINE 接龍貼上匯入
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quick add form */}
        {canEdit && (
          <form
            onSubmit={handleAddSingle}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-outline-variant"
          >
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={data.settings.mode === "doubles" ? "選手 1 姓名 *" : "選手姓名 *"}
              className="sm:col-span-3 rounded border border-outline-variant bg-surface-container-low text-on-surface placeholder:text-outline px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            {data.settings.mode === "doubles" && (
              <input
                type="text"
                value={partnerInput}
                onChange={(e) => setPartnerInput(e.target.value)}
                placeholder="搭檔姓名 *"
                className="sm:col-span-3 rounded border border-outline-variant bg-surface-container-low text-on-surface placeholder:text-outline px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            )}
            <input
              type="number"
              value={ratingInput}
              onChange={(e) => setRatingInput(e.target.value)}
              placeholder="積分 (選填)"
              className="sm:col-span-2 rounded border border-outline-variant bg-surface-container-low text-on-surface placeholder:text-outline px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <input
              type="text"
              value={clubInput}
              onChange={(e) => setClubInput(e.target.value)}
              placeholder="球館/單位 (選填)"
              className={`${
                data.settings.mode === "doubles" ? "sm:col-span-2" : "sm:col-span-3"
              } rounded border border-outline-variant bg-surface-container-low text-on-surface placeholder:text-outline px-3 py-2 text-sm focus:outline-none focus:border-primary`}
            />
            <input
              type="number"
              min={1}
              max={64}
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              placeholder="種子序"
              className={`${
                data.settings.mode === "doubles" ? "sm:col-span-1" : "sm:col-span-2"
              } rounded border border-outline-variant bg-surface-container-low text-on-surface placeholder:text-outline px-3 py-2 text-sm focus:outline-none focus:border-primary`}
            />
            <button
              type="submit"
              disabled={!nameInput.trim()}
              className={`${
                data.settings.mode === "doubles" ? "sm:col-span-1" : "sm:col-span-2"
              } inline-flex items-center justify-center gap-1 rounded bg-primary text-on-primary px-3 py-2 text-sm font-bold hover:bg-primary-container disabled:opacity-40 transition-colors`}
            >
              <Plus className="w-4 h-4" />
              新增
            </button>
          </form>
        )}

        {importNotice && (
          <div className="flex items-center justify-between rounded bg-success-container border border-tertiary/30 px-3.5 py-2 text-xs text-on-success-container font-medium">
            <span>{importNotice}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Group Controls */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container-low border border-outline-variant px-3.5 sm:px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleAutoDistribute("random")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-9 rounded bg-primary text-on-primary hover:bg-primary-container text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              一鍵隨機分組
            </button>
            <button
              type="button"
              onClick={() => handleAutoDistribute("snake")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-9 rounded bg-secondary-container text-on-secondary-container border border-secondary/40 hover:opacity-90 text-xs font-bold transition-opacity whitespace-nowrap shrink-0"
            >
              <Scale className="w-3.5 h-3.5 shrink-0" />
              種子／積分蛇形平衡分組
            </button>
            <button
              type="button"
              onClick={handleResetGroups}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-on-surface-variant text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              全部退回待分配
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-on-surface-variant">組名格式：</span>
            <button
              type="button"
              onClick={() => handleChangeNamingStyle("chinese")}
              className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-colors ${
                data.settings.groupNamingStyle === "chinese"
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
              }`}
            >
              甲乙丙丁
            </button>
            <button
              type="button"
              onClick={() => handleChangeNamingStyle("alpha")}
              className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-colors ${
                data.settings.groupNamingStyle === "alpha"
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
              }`}
            >
              A / B / C / D
            </button>
            <button
              type="button"
              onClick={handleAddGroup}
              disabled={data.groups.length >= 16}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-sm bg-success-container text-on-success-container border border-tertiary/30 text-xs font-bold hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              增加一組
            </button>
          </div>
        </div>
      )}

      {/* Drag & Drop Board */}
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Unassigned Pool */}
          <DroppableZone
            id="zone_unassigned"
            className="lg:col-span-4 rounded-lg border-2 border-dashed border-outline-variant bg-surface-container-low p-4 min-h-[260px]"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm text-on-surface">待分配選手池</h3>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-sm bg-surface-container-high text-on-surface tabular-nums">
                {unassignedParticipants.length} 人
              </span>
            </div>
            {unassignedParticipants.length === 0 ? (
              <div className="text-center py-10 text-xs text-on-surface-variant">
                {data.participants.length === 0
                  ? "請由上方新增選手，或上傳 Excel／貼上 LINE 報名名單"
                  : "所有選手皆已分組完成！可拖曳回此處取消分組"}
              </div>
            ) : (
              <div className="space-y-2">
                {unassignedParticipants.map((p) => (
                  <DraggablePlayerCard
                    key={p.id}
                    participant={p}
                    mode={data.settings.mode}
                    canEdit={canEdit}
                    groups={data.groups}
                    currentGroupId={null}
                    onToggleLock={handleToggleLock}
                    onRemove={handleRemoveParticipant}
                    onMoveToGroup={moveParticipantToGroup}
                  />
                ))}
              </div>
            )}
          </DroppableZone>

          {/* Groups Grid */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.groups.map((group) => {
              const members = group.participantIds
                .map((id) => participantMap.get(id))
                .filter((p): p is Participant => Boolean(p));

              return (
                <DroppableZone
                  key={group.id}
                  id={`zone_group_${group.id}`}
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 paper-shadow min-h-[200px] flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-outline-variant">
                    {editingGroupId === group.id ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveGroupRename(group.id);
                          }}
                          autoFocus
                          className="w-24 rounded-sm border border-primary bg-surface-container-low text-on-surface px-2 py-0.5 text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => saveGroupRename(group.id)}
                          className="p-1 text-tertiary hover:bg-success-container rounded-sm"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          setEditingGroupId(group.id);
                          setEditingGroupName(group.name);
                        }}
                        title={canEdit ? "點擊重新命名組別" : undefined}
                        className="flex items-center gap-2.5 text-left group/title"
                      >
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-primary text-on-primary font-display font-black text-sm">
                          {group.name}
                        </span>
                        <div>
                          <div className="font-bold text-on-surface text-sm group-hover/title:text-primary transition">
                            {group.name}組
                          </div>
                          <div className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                            {members.length} {data.settings.mode === "doubles" ? "組" : "人"}
                          </div>
                        </div>
                      </button>
                    )}

                    {canEdit && data.groups.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveGroup(group.id)}
                        title="移除此組"
                        className="p-1.5 rounded-sm text-on-surface-variant/50 hover:text-error hover:bg-error-container transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {members.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-on-surface-variant border border-dashed border-outline-variant rounded py-8">
                      將選手拖曳至此組
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {members.map((p) => (
                        <DraggablePlayerCard
                          key={p.id}
                          participant={p}
                          mode={data.settings.mode}
                          canEdit={canEdit}
                          groups={data.groups}
                          currentGroupId={group.id}
                          onToggleLock={handleToggleLock}
                          onRemove={handleRemoveParticipant}
                          onMoveToGroup={moveParticipantToGroup}
                        />
                      ))}
                    </div>
                  )}
                </DroppableZone>
              );
            })}
          </div>
        </div>

        <DragOverlay>
          {activeDragParticipant ? (
            <div className="rounded border-2 border-secondary bg-surface-container-high px-3.5 py-2.5 paper-shadow text-sm font-bold text-on-surface">
              {formatParticipantName(activeDragParticipant, data.settings.mode)}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* LINE Paste Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm modal-safe-pad">
          <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-lg bg-surface-container-lowest paper-shadow border border-outline-variant">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-on-primary">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="w-5 h-5 text-on-primary-container" />
                <h3 className="font-display font-bold text-sm">LINE 接龍 / 純文字批次匯入</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1 rounded text-on-primary/75 hover:text-on-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                每行一位
                {data.settings.mode === "doubles"
                  ? "雙打組合（以 / 或 + 分隔兩人，例如：劉士銘 / 王宥閎）"
                  : "選手"}
                ，系統會自動忽略開頭編號（如 `1.`、`2、`），也支援「姓名 積分」或「姓名, 積分, 球館」。
              </p>
              <textarea
                rows={8}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  data.settings.mode === "doubles"
                    ? "1. 劉士銘 / 王宥閎\n2. 陳聖武 / 張峻林\n3. 賴竑亦 / 莊哲偉"
                    : "1. 劉士銘 2150\n2. 王宥閎 2080\n3. 陳聖武, 2050, 大安桌球\n4. 黎昕祐"
                }
                className="w-full rounded border border-outline-variant bg-surface-container-low text-on-surface p-3 text-sm font-mono focus:outline-none focus:border-primary"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-on-surface-variant tabular-nums">
                  預估解析：
                  <strong className="text-primary font-mono">
                    {parseLineTextRoster(pasteText, data.settings.mode).length}
                  </strong>{" "}
                  筆
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteModal(false)}
                    className="px-4 py-2 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteImport}
                    disabled={parseLineTextRoster(pasteText, data.settings.mode).length === 0}
                    className="px-5 py-2 rounded text-xs font-bold bg-primary text-on-primary hover:bg-primary-container disabled:opacity-40"
                  >
                    確認匯入名單
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
