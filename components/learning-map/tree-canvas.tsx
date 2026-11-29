"use client";

import * as React from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";
import { LearningNodeCard, type LearningFlowNode } from "./learning-node";
import type { NodeWithState } from "@/lib/types";

const nodeTypes = { learningNode: LearningNodeCard };

function InnerTree({
  nodes,
  onSelect,
}: {
  nodes: NodeWithState[];
  onSelect: (node: NodeWithState) => void;
}) {
  const { t } = useI18n();
  const { fitView } = useReactFlow();

  const flowNodes: LearningFlowNode[] = React.useMemo(
    () =>
      nodes.map((n) => ({
        id: n.key,
        type: "learningNode",
        position: { x: n.positionX, y: n.positionY },
        data: { node: n, onSelect },
        draggable: false,
      })),
    [nodes, onSelect],
  );

  const statusByKey = React.useMemo(() => new Map(nodes.map((n) => [n.key, n.status])), [nodes]);

  const flowEdges: Edge[] = React.useMemo(() => {
    const list: Edge[] = [];
    for (const n of nodes) {
      for (const dep of n.dependencies) {
        const depCompleted = statusByKey.get(dep) === "completed";
        const activeTarget = n.status === "available" || n.status === "in_progress";
        const completedEdge = depCompleted && n.status === "completed";
        list.push({
          id: `${dep}->${n.key}`,
          source: dep,
          target: n.key,
          type: "smoothstep",
          animated: depCompleted && activeTarget,
          style: {
            stroke: completedEdge
              ? "var(--success)"
              : depCompleted && activeTarget
                ? "var(--accent)"
                : "var(--border-strong)",
            strokeWidth: completedEdge || (depCompleted && activeTarget) ? 2 : 1.5,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: completedEdge
              ? "var(--success)"
              : depCompleted && activeTarget
                ? "var(--accent)"
                : "var(--border-strong)",
          },
        });
      }
    }
    return list;
  }, [nodes, statusByKey]);

  React.useEffect(() => {
    const id = setTimeout(() => fitView({ padding: 0.18, duration: 250 }), 60);
    return () => clearTimeout(id);
  }, [nodes.length, fitView]);

  return (
    <div className="relative h-[620px] w-full overflow-hidden rounded-xl border border-border bg-surface/60">
      <div className="absolute right-3 top-3 z-10">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => fitView({ padding: 0.18, duration: 300 })}
        >
          <Maximize2 className="size-3.5" />
          {t.path.fitView}
        </Button>
      </div>

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.35}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--border-strong)" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export function TreeCanvas(props: { nodes: NodeWithState[]; onSelect: (node: NodeWithState) => void }) {
  return (
    <ReactFlowProvider>
      <InnerTree {...props} />
    </ReactFlowProvider>
  );
}
