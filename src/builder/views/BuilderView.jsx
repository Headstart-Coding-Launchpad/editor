import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, doc, getDocs, query, runTransaction, where } from 'firebase/firestore'
import LessonMetaPanel from '../components/LessonMetaPanel'
import LessonDetailsCard from '../components/LessonDetailsCard'
import TaskList from '../components/TaskList'
import TaskEditor from '../components/TaskEditor'
import GroupEditor from '../components/GroupEditor'
import ValidationPanel from '../components/ValidationPanel'
import TaskFeedbackPanel from '../components/TaskFeedbackPanel'
import BuilderToolbar from '../components/BuilderToolbar'
import PreviewView from './PreviewView'
import { useBuilderState } from '../hooks/useBuilderState'
import { useTypeAssets } from '../../shared/useTypeAssets'
import { isComposedLesson } from '../../shared/composedLesson'
import { getModuleAuthoring, SPRITE_LIBRARY_MODULE_TYPE } from '../../modules/definitions'
import { buildPrintHtml } from '../printLesson'
import { flattenTasks, applyTaskUpdate, equivalentTaskIds } from '../../shared/taskUtils'
import { normalizeTasksForExport } from '../lessonUtils'
import { decodeLessonFromFirestore, encodeLessonForFirestore } from '../../shared/lessonBlocksCodec'
import { lessonNeedsSealing } from '../../shared/lessonSeal'
import { applyLessonAuditMetadata } from '../../shared/lessonAudit'
import { firestore } from '../../shared/firebase'
import { useAuth } from '../../auth/useAuth'
import { useTopicLibrary } from '../../shared/topicLibrary'
import { collectLessonTopicReferences, validateLessonTopics } from '../../shared/topicAudit'
import { listTaskReviewNotes } from '../../app/reviewNotes/reviewNotesService'
import { confirmStoredLessonId } from '../storedLessonId'

export default function BuilderView({
  lesson,
  dirty,
  advanced = false,
  storedId: openedAsId = '',
  initialTaskId = null,
  onUpdate,
  onNew,
  onMarkSaved,
}) {
  const [previewing, setPreviewing] = useState(false)
  const [metaOpen, setMetaOpen] = useState(false)
  // A new lesson opens with its title, ID and level in the empty area (sketch OK'd 17 Dec 2026).
  const [detailsOpen, setDetailsOpen] = useState(() => !lesson.id || !lesson.title)
  // The stored lesson Save may write over (opened, confirmed or last saved); '' for a new one.
  const [storedId, setStoredId] = useState(openedAsId)
  const [saveStatus, setSaveStatus] = useState(null) // null | 'saving' | 'done' | 'error'
  const [taskFeedback, setTaskFeedback] = useState([])
  const [taskReviewNotes, setTaskReviewNotes] = useState([])
  const { role, user } = useAuth()
  const navigate = useNavigate()
  const {
    allTopics,
    loading: topicsLoading,
    error: topicsError,
  } = useTopicLibrary(lesson.type === 'composed' ? null : lesson.type)
  const hasTopicReferences = collectLessonTopicReferences(lesson).length > 0

  // The sprite library (Scratch's shared type assets) seeds a new sprite-library module task; a
  // composed lesson may add one.
  const { defaultSprites } = useTypeAssets(
    isComposedLesson(lesson) || getModuleAuthoring(lesson.type)?.spriteLibrary
      ? SPRITE_LIBRARY_MODULE_TYPE
      : null
  )

  const {
    selectedTaskId,
    selectedGroupId,
    selectTask,
    selectGroup,
    handleLessonUpdate,
    handleAddTask,
    handleAddGroup,
    handleAddSubtask,
    handleDuplicate,
    handleDelete,
    handleDeleteGroup,
    handleReorder,
    handleReorderSubtask,
    handleRenumberTasks,
    errors,
    warnings,
    selectedTask,
    selectedGroup,
    lessonForEditor,
    selectedTaskGroup,
  } = useBuilderState({ lesson, onUpdate, defaultSprites, initialTaskId })

  useEffect(() => {
    if (!selectedTaskId || !lesson?.id) {
      setTaskFeedback([])
      return
    }
    getDocs(
      query(
        collection(firestore, 'lessons', lesson.id, 'feedback'),
        // Feedback added from the CLI before ids were normalised stored the id as text ("4").
        where('taskId', 'in', equivalentTaskIds(selectedTaskId))
      )
    )
      .then((snap) => {
        const items = snap.docs.map((d) => d.data())
        items.sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0))
        setTaskFeedback(items)
      })
      .catch(() => setTaskFeedback([]))
  }, [lesson?.id, selectedTaskId])

  // Preview review notes (admins only, by the rules): read-only here, newest first.
  useEffect(() => {
    // Clear first so the last task's notes never show under the newly selected task.
    setTaskReviewNotes([])
    if (!selectedTaskId || !lesson?.id || role !== 'admin') return
    let cancelled = false
    listTaskReviewNotes(lesson.id, selectedTaskId)
      .then((notes) => !cancelled && setTaskReviewNotes(notes))
      .catch(() => !cancelled && setTaskReviewNotes([]))
    return () => {
      cancelled = true
    }
  }, [lesson?.id, selectedTaskId, role])

  function handleDownload() {
    if (errors.length) {
      alert('Cannot download — please fix these errors:\n\n' + errors.join('\n'))
      return
    }
    if (warnings.length) {
      const ok = confirm('Warnings:\n\n' + warnings.join('\n') + '\n\nDownload anyway?')
      if (!ok) return
    }
    const exported = {
      ...lesson,
      tasks: normalizeTasksForExport(lesson.tasks, { preserveIds: true }),
    }
    const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${lesson.id || 'lesson'}.json`
    a.click()
    URL.revokeObjectURL(url)
    onMarkSaved()
  }

  async function handleSave() {
    if (!lesson.id) {
      alert('Cannot save — lesson ID is required.')
      return
    }
    if (errors.length) {
      alert('Cannot save: please fix these errors.\n\n' + errors.join('\n'))
      return
    }
    if (hasTopicReferences && topicsLoading) {
      alert('Please wait for the current Topic Library check to finish before saving.')
      return
    }
    if (hasTopicReferences && topicsError) {
      alert(
        'Could not verify Topic Library entries, so the lesson was not saved: ' +
          topicsError.message
      )
      return
    }
    const topicValidation = validateLessonTopics(lesson, hasTopicReferences ? allTopics : [])
    if (hasTopicReferences && !topicValidation.valid) {
      alert(topicValidation.errors.join('\n'))
      return
    }
    setSaveStatus('saving')
    try {
      const exported = JSON.parse(
        JSON.stringify({
          ...lesson,
          tasks: normalizeTasksForExport(lesson.tasks, { preserveIds: true }),
        })
      )
      const lessonRef = doc(firestore, 'lessons', lesson.id)
      // Never over another stored lesson with this ID, even one created meanwhile.
      const audited = await runTransaction(firestore, async (tx) => {
        const snap = await tx.get(lessonRef)
        if (snap.exists() && lesson.id !== storedId) return null
        const existing = snap.exists() ? decodeLessonFromFirestore(snap.data()) : null
        const result = applyLessonAuditMetadata(existing, exported)
        // A lesson stored before answer sealing is rewritten (sealed) even when unchanged.
        if (result.material || (snap.exists() && lessonNeedsSealing(snap.data())))
          tx.set(lessonRef, encodeLessonForFirestore(result.lesson))
        return result
      })
      if (!audited) {
        setSaveStatus(null)
        alert(
          `Another lesson already has the ID "${lesson.id}", so this lesson was not saved. Give it a different ID in Lesson details.`
        )
        return
      }
      if (audited.material) onUpdate(audited.lesson)
      setStoredId(lesson.id)
      setSaveStatus('done')
      onMarkSaved()
    } catch (err) {
      console.error('Save failed:', err)
      setSaveStatus('error')
      setTimeout(() => setSaveStatus(null), 3000)
      alert('Failed to save: ' + err.message)
    }
  }

  function handlePrint() {
    const win = window.open('', '_blank')
    if (!win) {
      alert('Pop-up blocked — please allow pop-ups for this page and try again.')
      return
    }
    win.document.write(buildPrintHtml(lesson))
    win.document.close()
    win.focus()
    win.print()
  }

  function handleUpload() {
    if (dirty && !confirm('You have unsaved changes — download your lesson first.\n\nContinue?'))
      return
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = (e) => {
      const file = e.target.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = async (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result)
          if (!parsed.id || !parsed.tasks) throw new Error('Unrecognised format')
          setStoredId(await confirmStoredLessonId(parsed.id))
          handleLessonUpdate(parsed)
          const firstFlat = flattenTasks(parsed.tasks)
          selectTask(firstFlat[0]?.id ?? null)
        } catch (err) {
          alert('Could not load file: ' + err.message)
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }

  if (previewing) {
    return (
      <PreviewView
        lesson={lesson}
        onClose={(taskId) => {
          setPreviewing(false)
          if (taskId) selectTask(taskId)
        }}
        initialTaskId={selectedTaskId}
      />
    )
  }

  return (
    <div style={s.page}>
      <BuilderToolbar
        dirty={dirty}
        role={role}
        user={user}
        advanced={advanced}
        errors={errors}
        saveStatus={saveStatus}
        hasNoTasks={lesson.tasks.length === 0}
        onNew={onNew}
        onUpload={handleUpload}
        onPreview={() => setPreviewing(true)}
        onPrint={handlePrint}
        onDownload={handleDownload}
        onSave={handleSave}
        onBack={() => navigate(role === 'admin' ? '/admin' : '/')}
        onAccount={() => navigate('/account')}
      />

      {lesson.draft === true && (
        <div style={s.draftBanner}>
          DRAFT LESSON — incomplete tasks are allowed. Clear Draft only after full validation
          passes.
        </div>
      )}

      <div
        style={{
          ...s.body,
          gridTemplateColumns: metaOpen
            ? '320px 280px minmax(0, 1fr)'
            : '40px 280px minmax(0, 1fr)',
        }}
      >
        <aside style={metaOpen ? s.metaPane : s.metaPaneCollapsed}>
          {metaOpen ? (
            <LessonMetaPanel
              lesson={lesson}
              onUpdate={onUpdate}
              advanced={advanced}
              onCollapse={() => setMetaOpen(false)}
              topicState={{ topics: allTopics, loading: topicsLoading, error: topicsError }}
            />
          ) : (
            <div style={s.collapsedMetaStrip}>
              <button
                type="button"
                style={s.expandMetaBtn}
                onClick={() => setMetaOpen(true)}
                title="Expand lesson details"
              >
                ›
              </button>
            </div>
          )}
        </aside>

        <aside style={s.taskPane}>
          <TaskList
            tasks={lesson.tasks}
            selectedTaskId={selectedTaskId}
            selectedGroupId={selectedGroupId}
            onSelect={selectTask}
            onSelectGroup={selectGroup}
            onAdd={handleAddTask}
            onAddGroup={handleAddGroup}
            onAddSubtask={handleAddSubtask}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onDeleteGroup={handleDeleteGroup}
            onReorder={handleReorder}
            onReorderSubtask={handleReorderSubtask}
            onRenumber={handleRenumberTasks}
            isComposed={lesson.type === 'composed'}
          />
          <ValidationPanel key={selectedTaskId ?? 'none'} errors={errors} warnings={warnings} />
        </aside>

        <main style={s.main}>
          {selectedGroup && !selectedTask ? (
            <GroupEditor
              group={selectedGroup}
              onUpdate={(updatedGroup) => {
                handleLessonUpdate((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.type === 'group' && t.id === updatedGroup.id ? updatedGroup : t
                  ),
                }))
              }}
            />
          ) : selectedTask ? (
            <>
              <TaskEditor
                key={selectedTask.id}
                task={selectedTask}
                lesson={lessonForEditor}
                composedLesson={lesson.type === 'composed' ? lesson : null}
                advanced={advanced}
                parentGroup={selectedTaskGroup}
                validationErrors={errors}
                onUpdate={(updated) => {
                  handleLessonUpdate((prev) => ({
                    ...prev,
                    tasks: applyTaskUpdate(prev.tasks, selectedTaskGroup, selectedTask, updated),
                  }))
                }}
              />
              <TaskFeedbackPanel feedback={taskFeedback} reviewNotes={taskReviewNotes} />
            </>
          ) : (
            <div style={s.empty}>
              {detailsOpen && (
                <LessonDetailsCard
                  lesson={lesson}
                  storedId={storedId}
                  onUpdate={onUpdate}
                  onDone={() => setDetailsOpen(false)}
                />
              )}
              <p style={s.emptyNote}>
                Select a task from the left panel, or add a new one to get started.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

const s = {
  draftBanner: {
    padding: '7px 14px',
    background: '#fffbeb',
    borderBottom: '1px solid #fde68a',
    color: '#92400e',
    fontFamily: 'var(--font-body)',
    fontSize: '0.84rem',
    fontWeight: 700,
    letterSpacing: '.02em',
  },
  page: { display: 'flex', flexDirection: 'column', height: '100%' },
  body: {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: '320px 280px minmax(0, 1fr)',
    overflow: 'hidden',
  },
  metaPane: {
    background: '#fff',
    borderRight: '1px solid #e5e7eb',
    overflow: 'auto',
    display: 'flex',
    flexDirection: 'column',
  },
  metaPaneCollapsed: {
    background: '#fff',
    borderRight: '1px solid #e5e7eb',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  collapsedMetaStrip: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    width: '100%',
  },
  expandMetaBtn: {
    width: 28,
    height: 28,
    border: '1px solid #e5e7eb',
    borderRadius: 6,
    background: '#fff',
    color: 'var(--colour-primary)',
    cursor: 'pointer',
    fontSize: '1.15rem',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    padding: 0,
  },
  taskPane: {
    background: '#fff',
    borderRight: '1px solid #e5e7eb',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  main: {
    overflow: 'auto',
    background: '#f5f5f5',
    padding: 20,
    minWidth: 0,
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    color: '#9ca3af',
    fontFamily: 'var(--font-body)',
    fontSize: '0.95rem',
  },
  emptyNote: { margin: 'auto', textAlign: 'center' },
}
