"use client";

import { archestraApiSdk, type archestraApiTypes } from "@shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalDocsLink } from "@/components/external-docs-link";
import { LlmModelPicker } from "@/components/llm-model-picker";
import { WithPermissions } from "@/components/roles/with-permissions";
import {
  SettingsBlock,
  SettingsSaveBar,
  SettingsSectionStack,
} from "@/components/settings/settings-block";
import { CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getFrontendDocsUrl } from "@/lib/docs/docs";
import { useModelsWithApiKeys } from "@/lib/llm-models.query";
import {
  useOrganization,
  useUpdateLlmSettings,
} from "@/lib/organization.query";
import { useTeams } from "@/lib/teams/team.query";

type LimitCleanupInterval = NonNullable<
  NonNullable<
    archestraApiTypes.UpdateLlmSettingsData["body"]
  >["limitCleanupInterval"]
>;

const CLEANUP_INTERVAL_LABELS: Record<LimitCleanupInterval, string> = {
  "1h": "Every hour",
  "12h": "Every 12 hours",
  "24h": "Every 24 hours",
  "1w": "Every week",
  "1m": "Every month",
};

type CompressionScope = NonNullable<
  NonNullable<
    archestraApiTypes.UpdateLlmSettingsData["body"]
  >["compressionScope"]
>;
type CompressionMode = "disabled" | CompressionScope;
type LlmSettingsBody = NonNullable<
  archestraApiTypes.UpdateLlmSettingsData["body"]
> & {
  defaultUserLimitCleanupInterval?: LimitCleanupInterval;
  defaultUserLimitModel?: string[] | null;
  defaultUserLimitValue?: number | null;
};
type DefaultUserLimitModel = NonNullable<
  LlmSettingsBody["defaultUserLimitModel"]
>;
type OrganizationLlmSettings = NonNullable<
  ReturnType<typeof useOrganization>["data"]
> & {
  defaultUserLimitCleanupInterval?: LimitCleanupInterval | null;
  defaultUserLimitModel?: string[] | null;
  defaultUserLimitValue?: number | null;
};

const COMPRESSION_MODE_LABELS: Record<CompressionMode, string> = {
  disabled: "Disabled",
  organization: "Organization level",
  team: "Team level",
};

export default function LlmSettingsPage() {
  const { data: organizationData, isPending: isOrganizationPending } =
    useOrganization();
  const { data: teams, isPending: areTeamsPending } = useTeams();
  const { data: modelsWithApiKeys = [] } = useModelsWithApiKeys();
  const queryClient = useQueryClient();
  const organization = organizationData as OrganizationLlmSettings | undefined;
  const modelOptions = modelsWithApiKeys.map((model) => ({
    value: model.modelId,
    model: model.modelId,
    provider: model.provider,
    pricePerMillionInput: model.pricePerMillionInput ?? "0",
    pricePerMillionOutput: model.pricePerMillionOutput ?? "0",
  }));

  const [compressionMode, setCompressionMode] =
    useState<CompressionMode>("disabled");
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [cleanupInterval, setCleanupInterval] =
    useState<LimitCleanupInterval>("1h");
  const [isDefaultUserLimitEnabled, setIsDefaultUserLimitEnabled] =
    useState(false);
  const [defaultUserLimitValue, setDefaultUserLimitValue] = useState("");
  const [defaultUserLimitModel, setDefaultUserLimitModel] =
    useState<DefaultUserLimitModel>([]);
  const [defaultUserLimitCleanupInterval, setDefaultUserLimitCleanupInterval] =
    useState<LimitCleanupInterval>("1h");
  const toonDocsUrl = getFrontendDocsUrl(
    "platform-costs-and-limits",
    "toon-compression",
  );

  const updateLlmSettingsMutation = useUpdateLlmSettings(
    "LLM settings updated",
    "Failed to update LLM settings",
  );

  // Sync state when both organization and teams data are loaded
  useEffect(() => {
    if (!organization || !teams) return;
    if (organization.compressionScope === "organization") {
      setCompressionMode(
        organization.convertToolResultsToToon ? "organization" : "disabled",
      );
    } else {
      // Fall back to "disabled" if scope is "team" but no teams exist
      setCompressionMode(teams.length > 0 ? "team" : "disabled");
    }
    setCleanupInterval(
      (organization.limitCleanupInterval as LimitCleanupInterval) || "1h",
    );
    setIsDefaultUserLimitEnabled(
      organization.defaultUserLimitValue !== null &&
        organization.defaultUserLimitValue !== undefined,
    );
    setDefaultUserLimitValue(
      organization.defaultUserLimitValue
        ? String(organization.defaultUserLimitValue)
        : "",
    );
    setDefaultUserLimitModel(
      Array.isArray(organization.defaultUserLimitModel)
        ? organization.defaultUserLimitModel
        : [],
    );
    setDefaultUserLimitCleanupInterval(
      (organization.defaultUserLimitCleanupInterval as LimitCleanupInterval) ||
        "1h",
    );
    const enabledTeams = teams
      .filter((team) => team.convertToolResultsToToon)
      .map((team) => team.id);
    setSelectedTeamIds(enabledTeams);
  }, [organization, teams]);

  const loadedTeams = teams ?? [];

  // Determine if anything has changed from server state
  const serverCompressionMode: CompressionMode =
    organization?.compressionScope === "organization"
      ? organization?.convertToolResultsToToon
        ? "organization"
        : "disabled"
      : loadedTeams.length > 0
        ? "team"
        : "disabled";

  const serverCleanupInterval =
    (organization?.limitCleanupInterval as LimitCleanupInterval) || "1h";
  const serverDefaultUserLimitEnabled =
    organization?.defaultUserLimitValue !== null &&
    organization?.defaultUserLimitValue !== undefined;
  const serverDefaultUserLimitValue = organization?.defaultUserLimitValue
    ? String(organization.defaultUserLimitValue)
    : "";
  const serverDefaultUserLimitModel = Array.isArray(
    organization?.defaultUserLimitModel,
  )
    ? organization.defaultUserLimitModel
    : [];
  const serverDefaultUserLimitCleanupInterval =
    (organization?.defaultUserLimitCleanupInterval as LimitCleanupInterval) ||
    "1h";

  const serverTeamIds = loadedTeams
    .filter((team) => team.convertToolResultsToToon)
    .map((team) => team.id)
    .sort();

  const hasCompressionChanges =
    compressionMode !== serverCompressionMode ||
    (compressionMode === "team" &&
      JSON.stringify([...selectedTeamIds].sort()) !==
        JSON.stringify(serverTeamIds));

  const hasCleanupChanges = cleanupInterval !== serverCleanupInterval;
  const hasDefaultUserLimitChanges =
    isDefaultUserLimitEnabled !== serverDefaultUserLimitEnabled ||
    defaultUserLimitValue !== serverDefaultUserLimitValue ||
    JSON.stringify(defaultUserLimitModel) !==
      JSON.stringify(serverDefaultUserLimitModel) ||
    defaultUserLimitCleanupInterval !== serverDefaultUserLimitCleanupInterval;

  const isInitialLoading = isOrganizationPending || areTeamsPending;
  const hasChanges =
    !isInitialLoading &&
    (hasCompressionChanges || hasCleanupChanges || hasDefaultUserLimitChanges);

  const handleSave = async () => {
    const mutations: Promise<unknown>[] = [];

    // Collect compression settings mutation
    if (hasCompressionChanges) {
      if (compressionMode === "disabled") {
        mutations.push(
          updateLlmSettingsMutation.mutateAsync({
            compressionScope: "organization",
            convertToolResultsToToon: false,
          }),
        );
      } else if (compressionMode === "organization") {
        mutations.push(
          updateLlmSettingsMutation.mutateAsync({
            compressionScope: "organization",
            convertToolResultsToToon: true,
          }),
        );
      } else {
        mutations.push(
          updateLlmSettingsMutation
            .mutateAsync({
              compressionScope: "team",
              convertToolResultsToToon: false,
            })
            .then(() =>
              Promise.all(
                loadedTeams.map((team) =>
                  archestraApiSdk.updateTeam({
                    path: { id: team.id },
                    body: {
                      name: team.name,
                      description: team.description ?? undefined,
                      convertToolResultsToToon: selectedTeamIds.includes(
                        team.id,
                      ),
                    },
                  }),
                ),
              ),
            )
            .then(() => queryClient.invalidateQueries({ queryKey: ["teams"] })),
        );
      }
    }

    // Collect cleanup interval mutation
    if (hasCleanupChanges) {
      mutations.push(
        updateLlmSettingsMutation.mutateAsync({
          limitCleanupInterval: cleanupInterval,
        }),
      );
    }

    if (hasDefaultUserLimitChanges) {
      mutations.push(
        updateLlmSettingsMutation.mutateAsync({
          defaultUserLimitValue: isDefaultUserLimitEnabled
            ? Number(defaultUserLimitValue)
            : null,
          defaultUserLimitModel: isDefaultUserLimitEnabled
            ? defaultUserLimitModel
            : null,
          defaultUserLimitCleanupInterval: isDefaultUserLimitEnabled
            ? defaultUserLimitCleanupInterval
            : serverDefaultUserLimitCleanupInterval,
        } as LlmSettingsBody),
      );
    }

    const results = await Promise.allSettled(mutations);
    const failures = results.filter((r) => r.status === "rejected");
    if (failures.length > 0 && failures.length < results.length) {
      toast.error("Some settings failed to save. Please try again.");
    } else if (failures.length === results.length && failures.length > 0) {
      toast.error("Failed to save settings.");
    }
  };

  const handleCancel = () => {
    setCompressionMode(serverCompressionMode);
    setCleanupInterval(serverCleanupInterval);
    setIsDefaultUserLimitEnabled(serverDefaultUserLimitEnabled);
    setDefaultUserLimitValue(serverDefaultUserLimitValue);
    setDefaultUserLimitModel(serverDefaultUserLimitModel);
    setDefaultUserLimitCleanupInterval(serverDefaultUserLimitCleanupInterval);
    setSelectedTeamIds(
      loadedTeams
        .filter((team) => team.convertToolResultsToToon)
        .map((team) => team.id),
    );
  };

  return (
    <SettingsSectionStack>
      <SettingsBlock
        title="Apply compression to tool results"
        description={
          <>
            Reduce LLM token usage up to 60% by using TOON (Token-Oriented
            Object Notation) compression for tool results.
            {toonDocsUrl && (
              <>
                {" "}
                <ExternalDocsLink
                  href={toonDocsUrl}
                  className="text-inherit underline underline-offset-4"
                  showIcon={false}
                >
                  Learn how TOON compression works
                </ExternalDocsLink>
                .
              </>
            )}
          </>
        }
        control={
          <WithPermissions
            permissions={{ llmSettings: ["update"] }}
            noPermissionHandle="tooltip"
          >
            {({ hasPermission }) => (
              <Select
                value={compressionMode}
                onValueChange={(value: CompressionMode) =>
                  setCompressionMode(value)
                }
                disabled={updateLlmSettingsMutation.isPending || !hasPermission}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(COMPRESSION_MODE_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            )}
          </WithPermissions>
        }
      >
        {compressionMode === "team" && (
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Select teams</CardTitle>
            {loadedTeams.length === 0 ? (
              <p className="text-sm text-muted-foreground w-48">
                No teams available
              </p>
            ) : (
              <div className="w-48">
                <MultiSelect
                  value={selectedTeamIds}
                  onValueChange={setSelectedTeamIds}
                  placeholder="Select teams..."
                  items={loadedTeams.map((team) => ({
                    value: team.id,
                    label: team.name,
                  }))}
                  disabled={updateLlmSettingsMutation.isPending}
                />
              </div>
            )}
          </div>
        )}
      </SettingsBlock>
      <SettingsBlock
        title="Limit auto-cleanup interval"
        description="How often expired or exceeded usage limits are automatically reset."
        control={
          <WithPermissions
            permissions={{ llmSettings: ["update"] }}
            noPermissionHandle="tooltip"
          >
            {({ hasPermission }) => (
              <Select
                value={cleanupInterval}
                onValueChange={(value: LimitCleanupInterval) =>
                  setCleanupInterval(value)
                }
                disabled={updateLlmSettingsMutation.isPending || !hasPermission}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CLEANUP_INTERVAL_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            )}
          </WithPermissions>
        }
      />
      <SettingsBlock
        title="Default user limit"
        description="Applies a default token-cost limit to all current organization members and new users when they sign in."
        control={<span />}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-lg">
                Enable default user limit
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Keep shared user safeguards in sync from one organization
                setting.
              </p>
            </div>
            <WithPermissions
              permissions={{ llmSettings: ["update"] }}
              noPermissionHandle="tooltip"
            >
              {({ hasPermission }) => (
                <Checkbox
                  id="default-user-limit-enabled"
                  checked={isDefaultUserLimitEnabled}
                  onCheckedChange={(checked) =>
                    setIsDefaultUserLimitEnabled(checked === true)
                  }
                  disabled={
                    updateLlmSettingsMutation.isPending || !hasPermission
                  }
                />
              )}
            </WithPermissions>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Default models</Label>
              <LlmModelPicker
                multiple
                sortDirection="desc"
                models={modelOptions}
                value={
                  defaultUserLimitModel.length === 0
                    ? ["all"]
                    : defaultUserLimitModel
                }
                onValueChange={(values) => {
                  if (!isDefaultUserLimitEnabled) return;
                  setDefaultUserLimitModel(
                    values.includes("all") ? [] : values,
                  );
                }}
                editable
                includeAllOption
              />
            </div>

            <div className="space-y-2">
              <Label>Reset schedule</Label>
              <Select
                value={defaultUserLimitCleanupInterval}
                onValueChange={(value: LimitCleanupInterval) =>
                  setDefaultUserLimitCleanupInterval(value)
                }
                disabled={
                  updateLlmSettingsMutation.isPending ||
                  !isDefaultUserLimitEnabled
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CLEANUP_INTERVAL_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Default limit value ($)</Label>
            <Input
              value={defaultUserLimitValue}
              onChange={(event) =>
                setDefaultUserLimitValue(
                  event.target.value.replace(/[^0-9]/g, ""),
                )
              }
              placeholder="100"
              inputMode="numeric"
              disabled={
                updateLlmSettingsMutation.isPending ||
                !isDefaultUserLimitEnabled
              }
            />
          </div>
        </div>
      </SettingsBlock>
      <SettingsSaveBar
        hasChanges={hasChanges}
        isSaving={updateLlmSettingsMutation.isPending}
        permissions={{ llmSettings: ["update"] }}
        onSave={handleSave}
        onCancel={handleCancel}
      />
    </SettingsSectionStack>
  );
}
