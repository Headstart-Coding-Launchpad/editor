import React, { useState } from 'react'
import { filterChecksForInteraction } from '../../modules/checks'
import ExplainerEditor from './ExplainerEditor'
import QuizTask from '../../app/components/QuizTask'
import InformationTask from '../../app/components/InformationTask'
import { resolveAssetsPath } from '../../shared/assetPaths'
import { useLessonStorageAssets } from '../../shared/useLessonStorageAssets'
import { useTypeAssets } from '../../shared/useTypeAssets'
import { copyStarterToComplete } from '../lessonUtils'
import { Field, SpriteManager, BackdropManager } from './task-editor/TaskEditorFields'
import { QuizTypePicker, ActivityGallery } from './task-editor/ActivityPickers'
import ActivitySection from './task-editor/ActivitySection'
import {
  getModuleHostedActivityDefinitions,
  getTaskFormat,
  TASK_FORMATS,
} from '../../activities/registry.pure.js'
import {
  getActivityUi,
  getModuleHostedActivityUi,
  getTaskActivityUi,
} from '../../activities/registry.js'
import { toQuizTask, withQuizOptionObjects } from '../../activities/quiz/quizBuilder.js'
import { commonTaskFields, convertTaskToActivity } from '../taskFormat'
import { ScratchToolboxPicker } from '../../modules/scratch/scratchEditors'
import { useTaskEditorState } from '../hooks/useTaskEditorState'
import TaskPreviewPanel from './task-editor/TaskPreviewPanel'
import TaskOptionsSection from './task-editor/TaskOptionsSection'
import BadgeHintsField from './task-editor/BadgeHintsField'
import ShowVariablesField from './task-editor/ShowVariablesField'
import StageTargetField from './task-editor/StageTargetField'
import ScrubField from './task-editor/ScrubField'
import TaskStatusLine from './task-editor/TaskStatusLine'
import {
  TASK_EDITOR_TABS,
  getRememberedTaskEditorTab,
  rememberTaskEditorTab,
  taskEditorTabErrorCounts,
} from './task-editor/taskEditorTabs'
import PythonSlowMoField from '../../modules/python/slowMo/SlowMoField'
import { declaresPythonSlowMo } from '../../modules/python/slowMo/config'
import { getLessonModule } from '../../modules/registry'
import { getModuleAuthoring, getModuleDefinition } from '../../modules/definitions'
import { MARKUP_COPY_CODE_PLACEHOLDER } from '../../modules/moduleAuthoring'
import { LESSON_MODULE_TYPES } from '../../shared/composedLesson'
import {
  AnimatedPanelShell,
  CollapsedPanelRail,
  CollapseTabButton,
} from '../../app/components/CollapsiblePanelControls'

// Re-export for backward compatibility
export { ScratchToolboxPicker, SpriteManager, BackdropManager }

// "15 Oct 2026, 14:01" rather than a raw ISO timestamp; anything unparseable as it is.
function formatAuditTime(value) {
  const date = new Date(value)
  if (value == null || Number.isNaN(date.getTime())) return String(value ?? '')
  return date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

const BUILDER_MODULE_TYPES = LESSON_MODULE_TYPES.filter(
  (type) => !getModuleDefinition(type).capabilities.studioPanel
)

export default function TaskEditor({
  task,
  lesson,
  onUpdate,
  parentGroup,
  composedLesson = null,
  advanced = true, // the Builder passes false unless ?advanced=1 (hides the task module picker)
  // The Classroom's Edit Lesson: authoring metadata starts folded, at the bottom.
  sessionEdit = false,
  // The lesson's validation errors (BuilderView); this task's are counted on the tab that edits
  // the field, so an error on a hidden tab still shows.
  validationErrors = [],
}) {
  const [selectedFile, setSelectedFile] = useState(task.starterFiles?.[0]?.name ?? '')
  // The Builder's tab (Content, Settings, Authoring notes), remembered across tasks this session.
  // null until the author picks one: the remembered tab, checked against this task's tabs below.
  const [chosenTab, setActiveTab] = useState(null)
  // Visible by default while authoring a Draft lesson; collapsed by default once Draft is off,
  // since this section is author-only and adds noise for a lesson ready for full validation.
  const [authoringMetaCollapsed, setAuthoringMetaCollapsed] = useState(
    () => sessionEdit || lesson.draft !== true
  )
  // What the module declares for the Builder (null for an unregistered lesson type).
  const moduleDefinition = getModuleDefinition(lesson.type)
  const moduleAuthoring = moduleDefinition?.authoring ?? null
  const usesUnifiedCodeStages = moduleDefinition?.capabilities.unifiedStages === true
  const [codeTab, setCodeTab] = useState(usesUnifiedCodeStages ? 'stage_0' : 'starter')
  const [selectedCompleteFile, setSelectedCompleteFile] = useState('')
  const { typeStorageAssets } = useTypeAssets(lesson.type)
  const { storageAssets: lessonStorageAssets } = useLessonStorageAssets(
    lesson.id,
    lesson.storageAssets ?? []
  )
  const lessonWithStorageAssets = { ...lesson, storageAssets: lessonStorageAssets }
  const allStorageAssets = [
    ...lessonStorageAssets,
    ...typeStorageAssets.filter((a) => !lessonStorageAssets.some((b) => b.name === a.name)),
  ]
  const sharedAssetNames = lesson.sharedAssetNames ?? null
  const includedTypeAssets = moduleAuthoring?.previewTypeAssets
    ? sharedAssetNames !== null
      ? typeStorageAssets.filter((a) => sharedAssetNames.includes(a.name))
      : typeStorageAssets
    : []
  const iframeStorageAssets = [
    ...lessonStorageAssets.filter((a) => a.showInEditor),
    ...includedTypeAssets.filter((a) => !lessonStorageAssets.some((b) => b.name === a.name)),
  ]

  const lessonMod = getLessonModule(lessonWithStorageAssets.type)
  // What the Builder's Run does for the module (authoring.builderRun; an unregistered type builds
  // the HTML preview, as before).
  const builderRun = getModuleAuthoring(lessonMod?.type)?.builderRun ?? 'preview'
  const runsPyodide = builderRun === 'pyodide'
  const runsNothing = builderRun === 'none'
  const supportsCopyCode = lessonMod?.supportsCopyCode === true
  // Modules whose Python editor draws block brackets declare a showBlocks task field; the
  // brackets show unless the task sets showBlocks: false (src/shared/blockGuides.js).
  const usesPythonEditor = !!moduleDefinition?.taskFields?.some((f) => f.name === 'showBlocks')
  // Modules that declare copyAfter (python, turtle, arcade) offer the Copy code panel's place line.
  const usesCopyAnchor = !!moduleDefinition?.taskFields?.some((f) => f.name === 'copyAfter')
  // Modules that declare the showVariables task field (python, turtle) offer the name-tag panel.
  const usesVariablesPanel = !!moduleDefinition?.taskFields?.some((f) => f.name === 'showVariables')
  // Modules that declare the stageTarget task field (python) offer the Python Stage's target.
  const usesStageTarget = !!moduleDefinition?.taskFields?.some((f) => f.name === 'stageTarget')
  // Modules that declare the scrub task field (python, turtle, html) offer live scrubbing.
  const usesScrub = !!moduleDefinition?.taskFields?.some((f) => f.name === 'scrub')
  // Modules that declare Python slow-mo's own slowMo field (python, turtle) offer slow-mo.
  const usesPythonSlowMo = declaresPythonSlowMo(moduleDefinition)
  // Task format from the activity registry: 'information', 'quiz', 'activity', a
  // module-hosted activity's id ('code_arrange') or 'code' (drafts keep their own taskType and
  // edit like code tasks, as before).
  const taskFormat = getTaskFormat(task)
  const isQuiz = taskFormat === TASK_FORMATS.quiz
  const isInformation = taskFormat === TASK_FORMATS.information
  // A module-hosted activity (Arrange): edited with its BuilderEditor, inside a host module.
  const moduleActivity = getModuleHostedActivityUi(task)
  const isCodeArrange = !!moduleActivity
  const isActivity = taskFormat === TASK_FORMATS.activity
  // Choosing the Activity format opens the gallery; the task converts once one is picked.
  const [choosingActivityFor, setChoosingActivityFor] = useState(null)
  const choosingActivity = !isActivity && choosingActivityFor === task.id
  const showsActivity = isActivity || choosingActivity
  const isCompleteTab = !usesUnifiedCodeStages && codeTab === 'complete'
  const stageTabMatch = codeTab.match(/^stage_(\d+)$/)
  const activeStageIndex = stageTabMatch ? parseInt(stageTabMatch[1], 10) : null
  const isStageTab = activeStageIndex !== null
  const codeStages = task.codeStages ?? []
  const activeStage = isStageTab ? (codeStages[activeStageIndex] ?? null) : null
  const activePythonCode = isCompleteTab
    ? (task.completeCode ?? '')
    : isStageTab
      ? (activeStage?.code ?? '')
      : (task.starterCode ?? '')
  const activeFiles = isCompleteTab
    ? (task.completeFiles ?? [])
    : isStageTab
      ? (activeStage?.files ?? [])
      : (task.starterFiles ?? [])
  const activeEntryFile = isCompleteTab
    ? (task.completeEntryFile ?? task.entryFile ?? 'index.html')
    : isStageTab
      ? (activeStage?.entryFile ?? task.entryFile ?? 'index.html')
      : (task.entryFile ?? 'index.html')
  const explainerInlineCodeLanguages = lessonMod?.explainerInlineCodeLanguages ?? []
  const incompleteDraftWorkspace =
    lesson.draft === true &&
    !isQuiz &&
    !isInformation &&
    !isCodeArrange &&
    !showsActivity &&
    moduleAuthoring?.missingStarter(task) === true

  function set(field, value) {
    onUpdate({ ...task, [field]: value })
  }

  // badgeHints is optional: an empty one is removed rather than stored as {}.
  function setBadgeHints(badgeHints) {
    if (badgeHints) {
      onUpdate({ ...task, badgeHints })
      return
    }
    const { badgeHints: _badgeHints, ...rest } = task
    onUpdate(rest)
  }

  function setPriority(priority) {
    if (priority === 'core') {
      const { priority: _priority, ...rest } = task
      onUpdate(rest)
      return
    }
    set('priority', priority)
  }

  function handleModuleChange(moduleType) {
    if (moduleType === task.moduleType) return
    const next = { ...task, moduleType: moduleType || undefined }
    // A module-type conversion cannot safely retain an instance ID from an
    // imported composed lesson; it could resolve to the old workspace type.
    delete next.moduleId
    for (const field of [
      'starterCode',
      'completeCode',
      'starterFiles',
      'completeFiles',
      'entryFile',
      'completeEntryFile',
      'starterBlocks',
      'completeBlocks',
      'toolbox',
      'sprites',
      'backdrops',
      'variables',
      'starterFs',
      'completeFs',
      'startsInDir',
      'starterCircuit',
      'completeCircuit',
      'microcontroller',
      'ledBurnout',
      'starterDesktop',
      'completeDesktop',
      'availableApps',
      'arcadeDesign',
      'completeArcadeDesign',
      'arcadeTools',
      'codeStages',
      'carryCodeFrom',
      'carryBlocksFrom',
      'carryFsFrom',
      'carryDesktopFrom',
      'carryCircuitFrom',
      'carryCodeFromLesson',
      'carryBlocksFromLesson',
      'check',
      'feedbackChecks',
      'incorrectChecks',
      '_checkTested',
      'copyCode',
      'copyAfter',
      'copyBefore',
      'copyIdeas',
      'steps',
      'checkIt',
      'stuck',
      'image',
    ])
      delete next[field]
    onUpdate(next)
  }

  // Brackets are on by default, so only the off state is stored.
  function handleShowBlocksToggle(enabled) {
    if (!enabled) {
      onUpdate({ ...task, showBlocks: false })
      return
    }
    const { showBlocks: _showBlocks, ...rest } = task
    onUpdate(rest)
  }

  function handleCopyCodeToggle(enabled) {
    if (enabled) {
      onUpdate({ ...task, copyCode: task.copyCode ?? '' })
      return
    }
    const { copyCode: _copyCode, copyAfter: _after, copyBefore: _before, ...rest } = task
    onUpdate(rest)
  }

  // The Copy code panel's place line (copyAfter / copyBefore, platform request 134): at most one.
  const copyAnchorMode = task.copyAfter != null ? 'after' : task.copyBefore != null ? 'before' : ''
  function handleCopyAnchor(mode, text) {
    const { copyAfter: _after, copyBefore: _before, ...rest } = task
    if (!mode) onUpdate(rest)
    else onUpdate({ ...rest, [mode === 'after' ? 'copyAfter' : 'copyBefore']: text })
  }

  const {
    output,
    runStatus,
    running,
    runningTests,
    pyodideStatus,
    inputPrompt,
    iframeSrc,
    checkResult,
    checkResults,
    incorrectCheckResults,
    testResults,
    htmlPreviewOpen,
    quizSelectedAnswer,
    iframeRef,
    setCheckResults,
    setRunStatus,
    setCheckResult,
    setIframeSrc,
    setHtmlPreviewOpen,
    setQuizSelectedAnswer,
    handleRun,
    handleRunTests,
    handleStop,
    handleTestChecks,
    handleQuizPreviewSelect,
    handleInputSubmit,
    resetRunState,
  } = useTaskEditorState({
    task,
    lesson: lessonWithStorageAssets,
    activePythonCode,
    activeFiles,
    activeEntryFile,
    runsPyodide,
    runsNothing,
    set,
    iframeStorageAssets,
  })

  function handleCodeTabChange(tab) {
    if (tab === codeTab) return
    resetRunState()

    if (!usesUnifiedCodeStages && tab === 'complete') {
      lessonMod?.initCompleteTab?.(task, { onUpdate, selectedFile, setSelectedCompleteFile })
    }

    const stageMatch = tab.match(/^stage_(\d+)$/)
    if (stageMatch) {
      const idx = parseInt(stageMatch[1], 10)
      const stage = (task.codeStages ?? [])[idx]
      lessonMod?.initStageTab?.(stage, { setSelectedFile })
    }

    setCodeTab(tab)
  }

  function handleAddStage() {
    if (!lessonMod?.makeNewStage) return
    const existing = task.codeStages ?? []
    const newStage = lessonMod.makeNewStage(task, existing)
    const updated = [...existing, newStage]
    onUpdate({ ...task, codeStages: updated })
    setCodeTab(`stage_${updated.length - 1}`)
    lessonMod.initStageTab?.(newStage, { setSelectedFile })
  }

  function handleRemoveStage(idx) {
    const existing = task.codeStages ?? []
    const updated = existing.filter((_, i) => i !== idx)
    const feedbackChecks = task.feedbackChecks ?? task.incorrectChecks
    const updateFeedbackCheck = (check) => {
      const stageIndex = check?.stageOffer?.stageIndex
      if (!Number.isInteger(stageIndex)) return check
      if (stageIndex === idx) {
        const { stageOffer: _stageOffer, ...next } = check
        return next
      }
      return stageIndex > idx
        ? { ...check, stageOffer: { ...check.stageOffer, stageIndex: stageIndex - 1 } }
        : check
    }
    const nextFeedbackChecks = Array.isArray(feedbackChecks)
      ? feedbackChecks.map(updateFeedbackCheck)
      : feedbackChecks
        ? updateFeedbackCheck(feedbackChecks)
        : feedbackChecks
    onUpdate({
      ...task,
      codeStages: updated.length > 0 ? updated : undefined,
      ...(task.feedbackChecks != null ? { feedbackChecks: nextFeedbackChecks } : {}),
      ...(task.incorrectChecks != null ? { incorrectChecks: nextFeedbackChecks } : {}),
    })
    setCodeTab(
      updated.length > 0
        ? `stage_${Math.max(0, idx - 1)}`
        : usesUnifiedCodeStages
          ? 'stage_0'
          : 'starter'
    )
  }

  function handleTaskTypeChange(taskType) {
    resetRunState()
    setQuizSelectedAnswer('')

    if (taskType === 'activity') {
      // Pick from the gallery first; an activity task re-shows its gallery.
      if (!isActivity) setChoosingActivityFor(task.id)
      return
    }
    setChoosingActivityFor(null)
    // Closing the gallery by choosing the task's own format again leaves the task as it is.
    if (
      choosingActivity &&
      taskType === (isQuiz || isInformation || isCodeArrange ? taskFormat : 'code')
    ) {
      return
    }
    // Leaving an activity keeps only the fields every task format shares.
    const base = isActivity ? commonTaskFields(task) : task

    if (taskType === TASK_FORMATS.quiz) {
      onUpdate(toQuizTask(base))
      return
    }

    // A module-hosted activity's format (Arrange): the activity converts the task itself.
    const targetActivity = getActivityUi(taskType)
    if (targetActivity?.hostModules) {
      onUpdate(targetActivity.builderConvert(base))
      return
    }

    if (taskType === 'information') {
      const {
        options: _options,
        check: _check,
        carryCodeFrom: _c1,
        carryBlocksFrom: _c2,
        carryCodeFromLesson: _c3,
        carryBlocksFromLesson: _c4,
        starterCode: _sc,
        completeCode: _cc,
        starterFiles: _sf,
        completeFiles: _cf,
        entryFile: _ef,
        completeEntryFile: _ce,
        toolbox: _tb,
        starterBlocks: _sb,
        completeBlocks: _cb,
        predefinedBlocks: _pb,
        prebuiltStacks: _ps,
        starterFs: _starterFs,
        completeFs: _completeFs,
        carryFsFrom: _carryFsFrom,
        starterCircuit: _starterCircuit,
        completeCircuit: _completeCircuit,
        carryCircuitFrom: _carryCircuitFrom,
        microcontroller: _microcontroller,
        copyCode: _copyCode,
        copyAfter: _copyAfter,
        copyBefore: _copyBefore,
        copyIdeas: _copyIdeas,
        interactionMode: _im,
        _checkTested,
        lines: _lines,
        distractors: _distractors,
        ...rest
      } = base
      onUpdate({
        ...rest,
        taskType: 'information',
        informationType: base.informationType ?? 'standard',
        explainer: base.explainer ?? '',
      })
      return
    }

    const {
      taskType: _t,
      informationType: _i,
      options: _o,
      lines: _l2,
      distractors: _d2,
      ...rest
    } = base
    const typeFields = lessonMod?.makeCodeTaskFields(base) ?? {}
    onUpdate({ ...rest, ...typeFields, check: null })
  }

  function handleInteractionModeChange(interactionMode) {
    const nextChecks = filterChecksForInteraction(task.check, interactionMode)
    onUpdate({
      ...task,
      interactionMode,
      check: task.check ? (nextChecks.length > 0 ? nextChecks : null) : task.check,
      _checkTested: false,
    })
    setCheckResults(null)
    setRunStatus(null)
  }

  // A quiz sub-type or a gallery activity was chosen: the activity converts the task itself
  // (quizzes keep the fields they share; other activities start from their defaultTask).
  function handleActivityChange(definition) {
    setQuizSelectedAnswer('')
    setCheckResults(null)
    setRunStatus(null)
    setChoosingActivityFor(null)
    // Re-choosing the current activity keeps the task (a quiz re-applies its type, as before).
    if (!definition.legacy && getTaskActivityUi(task)?.id === definition.id) return
    const base = isActivity ? commonTaskFields(task) : task
    onUpdate(convertTaskToActivity(base, definition))
  }

  function handleResetCompleteToStarter() {
    if (!window.confirm('Replace the complete code with the starter code?')) return
    const updates = copyStarterToComplete(task, lesson.type)
    onUpdate({ ...task, ...updates })
    // File-tab modules (html) reselect the complete entry file and close the preview.
    if (moduleAuthoring?.fileTabs) {
      setSelectedCompleteFile(updates.completeEntryFile ?? updates.completeFiles?.[0]?.name ?? '')
      setIframeSrc(null)
      setHtmlPreviewOpen(false)
    }
  }

  const resetToStarterBtn = isCompleteTab ? (
    <button type="button" className="te-secondary-btn" onClick={handleResetCompleteToStarter}>
      Reset to starter code
    </button>
  ) : null

  // Author-only notes. In the Builder they are the Authoring notes tab, always open; in the
  // Classroom's Edit Lesson (`sessionEdit`) they start folded and sit at the bottom, under what a
  // tutor changes mid-lesson (HSC Audit, Visual Review 26).
  const authoringMetaFields = (
    <>
      <Field
        label="Authoring intent (Markdown)"
        hint="Visible to authors only; students never see this field."
      >
        <ExplainerEditor
          title={task.title || 'Task intent'}
          value={task.intent ?? ''}
          onChange={(value) => set('intent', value)}
          lessonType={lesson.type}
          inlineCodeLanguages={explainerInlineCodeLanguages}
          assets={lesson.assets ?? []}
          assetsPath={lesson.assetsPath ? resolveAssetsPath(lesson.assetsPath) : ''}
          storageAssets={allStorageAssets}
        />
      </Field>

      <Field label="Task activity" hint="Visible to authors only; students never see this field.">
        <input
          className="te-input"
          value={task.taskActivity ?? ''}
          onChange={(e) => set('taskActivity', e.target.value)}
          placeholder="e.g. Pair-share discussion, quick demo, whiteboard sketch"
        />
      </Field>

      {task.taskType !== 'information' && <BadgeHintsField task={task} onChange={setBadgeHints} />}

      {(task.intentLastChangedAt || task.taskLastChangedAt) && (
        <div style={s.auditMeta}>
          {task.intentLastChangedAt && (
            <span>Intent updated: {formatAuditTime(task.intentLastChangedAt)}</span>
          )}
          {task.taskLastChangedAt && (
            <span>Task content updated: {formatAuditTime(task.taskLastChangedAt)}</span>
          )}
        </div>
      )}
    </>
  )

  const authoringMeta = authoringMetaCollapsed ? (
    <CollapsedPanelRail
      onClick={() => setAuthoringMetaCollapsed(false)}
      label="Authoring metadata"
      direction="down"
      orientation="horizontal"
      title="Show authoring metadata"
      ariaLabel="Show authoring metadata"
    />
  ) : (
    <AnimatedPanelShell animate>
      <div style={s.authoringMetaSection}>
        <div style={s.authoringMetaHeader}>
          <span style={s.authoringMetaHeaderLabel}>Authoring metadata</span>
          <CollapseTabButton
            onClick={() => setAuthoringMetaCollapsed(true)}
            direction="left"
            title="Collapse authoring metadata"
            ariaLabel="Collapse authoring metadata"
            style={s.authoringMetaCollapseBtn}
          />
        </div>
        {authoringMetaFields}
      </div>
    </AnimatedPanelShell>
  )

  const taskFormats = [
    {
      value: TASK_FORMATS.code,
      label: moduleAuthoring?.codeFormat.label ?? 'Code',
      iconType: moduleAuthoring?.codeFormat.icon ?? 'code',
    },
    { value: 'information', label: 'Information', iconType: 'information' },
    { value: 'quiz', label: 'Quiz', iconType: 'quiz' },
    { value: 'activity', label: 'Activity', iconType: 'activity' },
    // Module-hosted activity formats (Arrange), where the activity allows them
    // (availableIn: composed lessons for code_arrange).
    ...getModuleHostedActivityDefinitions()
      .filter((definition) => definition.availableIn(composedLesson))
      .map((definition) => ({
        value: definition.id,
        label: definition.label,
        iconType: definition.id,
      })),
  ]
  const activeFormat = showsActivity
    ? 'activity'
    : isQuiz || isInformation || isCodeArrange
      ? taskFormat
      : 'code'

  // What the Settings tab holds for this task (code tasks: optional features and Task options).
  const codeFeatures = !isQuiz && !isInformation && !showsActivity && !isCodeArrange
  const showsCopyCode = !isQuiz && !isInformation && !showsActivity && supportsCopyCode
  const showsTaskOptions = codeFeatures
  // Code tasks always have Task options, so the Settings tab has fields for them.
  const hasSettings = showsCopyCode || codeFeatures
  const tabErrors = taskEditorTabErrorCounts(
    validationErrors,
    (lesson.tasks ?? []).findIndex((t) => t?.id === task.id) + 1,
    { hasSettings }
  )
  const activeTab =
    chosenTab ??
    (sessionEdit
      ? 'content'
      : getRememberedTaskEditorTab(
          hasSettings ? ['content', 'settings', 'notes'] : ['content', 'notes']
        ))

  const titleRow = (
    <div className="te-title-row">
      <Field label="Task title">
        <input
          className="te-input"
          value={task.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={parentGroup ? 'e.g. Counted loops' : 'e.g. Hello World'}
        />
      </Field>

      <Field label="Minutes">
        <input
          className="te-input"
          type="number"
          min="0.5"
          step="0.5"
          aria-label="Estimated time (minutes)"
          value={task.estimatedMinutes ?? ''}
          onChange={(e) => {
            const value = e.target.value
            if (value === '') {
              set('estimatedMinutes', undefined)
              return
            }
            const parsed = Number.parseFloat(value)
            set('estimatedMinutes', Math.max(0.5, Number.isFinite(parsed) ? parsed : 0.5))
          }}
          placeholder="e.g. 7.5"
        />
      </Field>
    </div>
  )

  const statusLine = (
    <TaskStatusLine
      task={task}
      onPriorityChange={setPriority}
      onMustSeeChange={(checked) => set('mustSee', checked ? true : undefined)}
      onModeChange={(mode) => set('taskMode', mode === 'both' ? undefined : mode)}
      formats={taskFormats}
      activeFormat={activeFormat}
      onFormatChange={handleTaskTypeChange}
    />
  )

  const moduleField = !isInformation &&
    !isQuiz &&
    !showsActivity &&
    advanced &&
    composedLesson?.type === 'composed' && (
      <Field
        label="Code task module"
        hint="Choose the workspace for this task. Changing it clears code, checks, stages, and carry-through settings."
      >
        <div className="te-info-type-grid">
          {(moduleActivity?.hostModules ?? BUILDER_MODULE_TYPES)
            // A Roblox task has no step editor, so it is only offered where one already is.
            .concat(
              getModuleDefinition(task.moduleType)?.capabilities.studioPanel ? task.moduleType : []
            )
            .map((moduleType) => {
              const active = task.moduleType === moduleType
              const { icon, shortLabel, pickerHint } = getModuleDefinition(moduleType).meta
              return (
                <button
                  key={moduleType}
                  type="button"
                  className={
                    active ? 'te-info-type-btn te-info-type-btn--active' : 'te-info-type-btn'
                  }
                  onClick={() => handleModuleChange(moduleType)}
                >
                  <span className="te-info-type-label">
                    {icon} {shortLabel}
                  </span>
                  <span className="te-info-type-hint">{pickerHint}</span>
                </button>
              )
            })}
        </div>
      </Field>
    )

  const informationFields = isInformation && (
    <>
      <Field label="Information type">
        <div className="te-info-type-grid">
          {[
            { value: 'standard', label: 'Standard', hint: 'Markdown explainer' },
            { value: 'recap', label: 'Two Pane View', hint: 'Two editable markdown panes' },
            { value: 'introduction', label: 'Introduction', hint: 'Lesson metadata slide' },
            {
              value: 'badges',
              label: 'Badge Summary',
              hint: "🎖️ Today's Coding Moments (live only)",
            },
          ].map((option) => {
            const active = (task.informationType ?? 'standard') === option.value
            return (
              <button
                key={option.value}
                type="button"
                className={
                  active ? 'te-info-type-btn te-info-type-btn--active' : 'te-info-type-btn'
                }
                onClick={() => set('informationType', option.value)}
              >
                <span className="te-info-type-label">{option.label}</span>
                <span className="te-info-type-hint">{option.hint}</span>
              </button>
            )
          })}
        </div>
      </Field>

      {(task.informationType ?? 'standard') === 'recap' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={s.markdownLabel}>Left pane (Markdown)</span>
          <ExplainerEditor
            title={task.title}
            value={task.leftContent ?? ''}
            onChange={(v) => set('leftContent', v)}
            lessonType={lesson.type}
            inlineCodeLanguages={explainerInlineCodeLanguages}
            assets={lesson.assets ?? []}
            assetsPath={lesson.assetsPath ? resolveAssetsPath(lesson.assetsPath) : ''}
            storageAssets={allStorageAssets}
          />
        </div>
      )}
    </>
  )

  const explainerField = (task.informationType ?? 'standard') !== 'introduction' && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={s.markdownLabel}>
          {isInformation && (task.informationType ?? 'standard') === 'recap'
            ? 'Right pane (Markdown)'
            : 'Explainer (Markdown)'}
        </span>
        <label className="te-check-toggle">
          <input
            type="checkbox"
            checked={task.explainer !== null && task.explainer !== undefined}
            onChange={(e) => set('explainer', e.target.checked ? '' : null)}
          />
          Enable
        </label>
      </div>
      {task.explainer !== null && task.explainer !== undefined && (
        <ExplainerEditor
          title={task.title}
          value={task.explainer}
          onChange={(v) => set('explainer', v)}
          lessonType={lesson.type}
          inlineCodeLanguages={explainerInlineCodeLanguages}
          assets={lesson.assets ?? []}
          assetsPath={lesson.assetsPath ? resolveAssetsPath(lesson.assetsPath) : ''}
          storageAssets={allStorageAssets}
        />
      )}
    </div>
  )

  // Old string-shaped quiz options are shown (and saved on the next edit) as {id, text}.
  const quizTask = isQuiz ? withQuizOptionObjects(task) : task

  const taskBody = isInformation ? (
    <TaskPreviewPanel task={task} draft={lesson.draft}>
      <div className="te-info-preview">
        <InformationTask task={task} lesson={lesson} />
      </div>
    </TaskPreviewPanel>
  ) : isQuiz ? (
    <>
      <QuizTypePicker task={task} onSelect={handleActivityChange} />
      {(() => {
        // Each quiz sub-type's editor lives in its activity's ui.jsx (BuilderEditor).
        const QuizEditor = getTaskActivityUi(task)?.BuilderEditor
        return QuizEditor ? (
          <QuizEditor task={quizTask} onUpdate={onUpdate} lessonType={lesson.type} />
        ) : null
      })()}
      <TaskPreviewPanel task={task} draft={lesson.draft}>
        <QuizTask
          task={quizTask}
          showQuestion
          selectedAnswer={quizSelectedAnswer}
          onSelectAnswer={handleQuizPreviewSelect}
          submitted={runStatus === 'submitted'}
          checkPassed={checkResults?.every((r) => r.passed) ?? false}
        />
        {checkResults !== null &&
          (() => {
            const allPassed = checkResults.every((r) => r.passed)
            return (
              <div
                style={{
                  border: '1px solid',
                  borderRadius: 8,
                  padding: '10px 14px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.88rem',
                  lineHeight: 1.6,
                  background: allPassed ? '#f0fdf4' : '#fffbeb',
                  borderColor: allPassed ? '#bbf7d0' : '#fde68a',
                }}
              >
                {task.quizType === 'confidence'
                  ? 'Rating submitted — any confidence level completes this task.'
                  : task.quizType === 'poll'
                    ? 'Vote recorded — polls are never marked; any choice completes this task.'
                    : allPassed
                      ? 'Check passes — students will see the completion banner.'
                      : task.quizType === 'match' || task.quizType === 'fill_blank'
                        ? 'Check does not pass — try placing the correct answers in the preview.'
                        : task.quizType === 'code_lines'
                          ? 'Not the answer line — pick the ticked line(s) in the preview to see it pass.'
                          : 'Check does not pass — review the answer or check configuration.'}
              </div>
            )
          })()}
      </TaskPreviewPanel>
    </>
  ) : showsActivity ? (
    isActivity ? (
      <ActivitySection
        task={task}
        lesson={lesson}
        onUpdate={onUpdate}
        onChooseActivity={handleActivityChange}
      />
    ) : (
      <ActivityGallery task={task} onSelect={handleActivityChange} />
    )
  ) : moduleActivity?.BuilderEditor ? (
    <moduleActivity.BuilderEditor task={task} onUpdate={onUpdate} lessonType={lesson.type} />
  ) : incompleteDraftWorkspace ? (
    <div style={s.incompleteDraft}>
      This draft task has no {moduleAuthoring.missingStarterLabel} yet. Choose the Code format above
      to initialise the standard editor fields, then continue editing the task.
    </div>
  ) : lessonMod?.BuilderWorkspace ? (
    <lessonMod.BuilderWorkspace
      task={task}
      lesson={lesson}
      onUpdate={onUpdate}
      codeTab={codeTab}
      codeStages={codeStages}
      activePythonCode={activePythonCode}
      selectedFile={selectedFile}
      selectedCompleteFile={selectedCompleteFile}
      setSelectedFile={setSelectedFile}
      setSelectedCompleteFile={setSelectedCompleteFile}
      running={running}
      runningTests={runningTests}
      pyodideStatus={pyodideStatus}
      htmlPreviewOpen={htmlPreviewOpen}
      setHtmlPreviewOpen={setHtmlPreviewOpen}
      iframeSrc={iframeSrc}
      iframeRef={iframeRef}
      inputPrompt={inputPrompt}
      output={output}
      runStatus={runStatus}
      checkResult={checkResult}
      setCheckResult={setCheckResult}
      checkResults={checkResults}
      incorrectCheckResults={incorrectCheckResults}
      testResults={testResults}
      handleCodeTabChange={handleCodeTabChange}
      handleAddStage={handleAddStage}
      handleRemoveStage={handleRemoveStage}
      handleRun={handleRun}
      handleStop={handleStop}
      handleRunTests={handleRunTests}
      handleTestChecks={handleTestChecks}
      handleInputSubmit={handleInputSubmit}
      resetToStarterBtn={resetToStarterBtn}
    />
  ) : (
    <div style={s.unknownType}>
      Unrecognised lesson type "{lesson.type}" — no builder workspace available for this task.
    </div>
  )

  // Content: what the task is (title, minutes, set-once line), then the body first. Information
  // tasks keep their type, panes and explainer above the preview.
  const contentTab = (
    <>
      {titleRow}
      {statusLine}
      {moduleField}
      {isInformation ? (
        <>
          {informationFields}
          {explainerField}
          {taskBody}
        </>
      ) : (
        <>
          {taskBody}
          {explainerField}
        </>
      )}
    </>
  )

  const optionalFeatures = (
    <>
      {showsCopyCode && (
        <Field label="Copy code panel" hint="optional">
          <div style={s.copyCodeEditor}>
            {/* Idea tabs are edited in the lesson file for now; the Builder keeps them. */}
            {Array.isArray(task.copyIdeas) && (
              <p className="te-tab-empty" data-testid="task-editor-copy-ideas">
                Idea tabs: {task.copyIdeas.map((i) => [i?.emoji, i?.title].join(' ')).join(' · ')}.
                Edit them in the lesson file (copyIdeas); leave Copy code off.
              </p>
            )}
            <label className="te-check-toggle" style={{ alignSelf: 'flex-start' }}>
              <input
                type="checkbox"
                checked={task.copyCode !== null && task.copyCode !== undefined}
                onChange={(e) => handleCopyCodeToggle(e.target.checked)}
              />
              Enable
            </label>
            {task.copyCode !== null && task.copyCode !== undefined && (
              <textarea
                className="te-input"
                style={s.copyCodeTextarea}
                value={task.copyCode ?? ''}
                onChange={(e) => set('copyCode', e.target.value)}
                spellCheck={false}
                placeholder={moduleAuthoring?.copyCodePlaceholder ?? MARKUP_COPY_CODE_PLACEHOLDER}
              />
            )}
            {task.copyCode !== null && task.copyCode !== undefined && usesCopyAnchor && (
              <div style={s.copyAnchorRow}>
                <select
                  className="te-select"
                  aria-label="Where the lines go"
                  value={copyAnchorMode}
                  onChange={(e) =>
                    handleCopyAnchor(e.target.value, task.copyAfter ?? task.copyBefore ?? '')
                  }
                  title="Shows a line of the student's code, dimmed, so they see where to type"
                >
                  <option value="">No place line</option>
                  <option value="after">After this line</option>
                  <option value="before">Before this line (top of the code)</option>
                </select>
                {copyAnchorMode && (
                  <input
                    className="te-input"
                    style={s.copyAnchorInput}
                    aria-label="The place line"
                    value={task.copyAfter ?? task.copyBefore ?? ''}
                    onChange={(e) => handleCopyAnchor(copyAnchorMode, e.target.value)}
                    spellCheck={false}
                    placeholder="The line exactly as it is in the code"
                  />
                )}
              </div>
            )}
          </div>
        </Field>
      )}

      {codeFeatures && usesPythonEditor && (
        <Field label="Block brackets" hint="optional">
          <label className="te-check-toggle" style={{ alignSelf: 'flex-start' }}>
            <input
              type="checkbox"
              checked={task.showBlocks !== false}
              onChange={(e) => handleShowBlocksToggle(e.target.checked)}
            />
            Show coloured brackets for each indented block (students can hide them)
          </label>
        </Field>
      )}

      {codeFeatures && usesVariablesPanel && <ShowVariablesField task={task} onUpdate={onUpdate} />}

      {codeFeatures && usesStageTarget && <StageTargetField task={task} onUpdate={onUpdate} />}

      {codeFeatures && usesScrub && <ScrubField task={task} onUpdate={onUpdate} />}

      {codeFeatures && usesPythonSlowMo && (
        <Field label="Slow-mo" hint="optional">
          <PythonSlowMoField task={task} onUpdate={onUpdate} />
        </Field>
      )}
    </>
  )

  const taskOptions = showsTaskOptions && (
    <TaskOptionsSection
      task={task}
      lesson={lessonWithStorageAssets}
      onUpdate={onUpdate}
      activePythonCode={activePythonCode}
      activeFiles={activeFiles}
      output={output}
      setCheckResults={setCheckResults}
      setRunStatus={setRunStatus}
      handleInteractionModeChange={handleInteractionModeChange}
    />
  )

  // The Classroom's Edit Lesson: one column, no tabs, authoring notes folded at the bottom.
  if (sessionEdit) {
    return (
      <div className="te-wrap">
        {contentTab}
        {optionalFeatures}
        {taskOptions}
        {authoringMeta}
      </div>
    )
  }

  function chooseTab(tab) {
    setActiveTab(tab)
    rememberTaskEditorTab(tab)
  }

  function handleTabKeyDown(event) {
    const count = TASK_EDITOR_TABS.length
    const index = TASK_EDITOR_TABS.findIndex((t) => t.id === activeTab)
    const target = {
      ArrowRight: (index + 1) % count,
      ArrowLeft: (index - 1 + count) % count,
      Home: 0,
      End: count - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    const next = TASK_EDITOR_TABS[target]
    chooseTab(next.id)
    event.currentTarget.parentElement?.querySelector(`#te-tab-${next.id}`)?.focus()
  }

  return (
    <div className="te-wrap">
      <div className="te-editor-tabs" role="tablist" aria-label="Task editor">
        {TASK_EDITOR_TABS.map(({ id, label }) => {
          const selected = activeTab === id
          const errorCount = tabErrors[id]
          return (
            <button
              key={id}
              id={`te-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`te-tab-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              className="te-editor-tab"
              onClick={() => chooseTab(id)}
              onKeyDown={handleTabKeyDown}
            >
              {label}
              {errorCount > 0 && (
                <span
                  className="te-editor-tab__count"
                  aria-label={`${errorCount} error${errorCount === 1 ? '' : 's'}`}
                  title={`${errorCount} validation error${errorCount === 1 ? '' : 's'} here`}
                >
                  {errorCount}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {/* Every panel stays mounted (hidden when not chosen) so the code editor's undo, cursor
          and scroll, and the HTML preview iframe, survive a trip to another tab. */}
      {TASK_EDITOR_TABS.map(({ id }) => (
        <div
          key={id}
          className="te-tab-panel"
          role="tabpanel"
          id={`te-tab-panel-${id}`}
          aria-labelledby={`te-tab-${id}`}
          hidden={activeTab !== id}
        >
          {id === 'content' ? (
            contentTab
          ) : id === 'notes' ? (
            <div style={s.authoringMetaSection}>{authoringMetaFields}</div>
          ) : hasSettings ? (
            <>
              {optionalFeatures}
              {taskOptions}
            </>
          ) : (
            <p className="te-tab-empty">
              No extra settings for this task format. Priority, Must see and Available in are on the
              Content tab.
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

const s = {
  markdownLabel: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.88rem',
    color: 'var(--colour-text)',
  },
  unknownType: {
    padding: '10px 12px',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 8,
    fontFamily: 'var(--font-body)',
    fontSize: '0.86rem',
    color: '#991b1b',
  },
  authoringMetaSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    border: '1px dashed #d8b4fe',
    background: '#faf5ff',
  },
  authoringMetaHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  authoringMetaHeaderLabel: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.8rem',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    color: 'var(--colour-primary)',
  },
  authoringMetaCollapseBtn: {
    width: 26,
    fontSize: 15,
  },
  auditMeta: {
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
    padding: '8px 10px',
    borderRadius: 6,
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    fontFamily: 'var(--font-body)',
    fontSize: '0.76rem',
    color: '#64748b',
  },
  incompleteDraft: {
    padding: '12px 14px',
    borderRadius: 8,
    background: '#fffbeb',
    border: '1px solid #fde68a',
    fontFamily: 'var(--font-body)',
    fontSize: '0.88rem',
    color: '#92400e',
    lineHeight: 1.5,
  },
  copyCodeEditor: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  copyAnchorRow: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  copyAnchorInput: { flex: '1 1 220px', fontFamily: 'var(--font-code)', fontSize: '0.84rem' },
  copyCodeTextarea: {
    minHeight: 150,
    resize: 'vertical',
    fontFamily: 'var(--font-code)',
    fontSize: '0.84rem',
    lineHeight: 1.45,
    whiteSpace: 'pre',
    overflow: 'auto',
  },
}
