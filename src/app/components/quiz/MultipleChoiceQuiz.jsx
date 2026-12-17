import React from 'react'
import { InlineMarkdown, MarkdownRenderer } from '../../../shared/markdown'
import CheckFeedbackBanner from '../CheckFeedbackBanner'
import { encodePollChoice, parsePollChoice } from '../../../shared/classPolls'
import { useChoiceEntrance } from '../../../activities/ui/choiceEntrance.jsx'
import {
  optionHasPicture,
  quizHasPictureOptions,
  quizOptionAriaLabel,
  quizOptionDescription,
  quizOptionLabel,
} from '../../../shared/quizPictureOptions'
import { QuizOptionPicture } from './QuizOptionPicture'
import {
  baseStyles as s,
  fitScratchQuizScale,
  nextPictureNarrow,
  normalizeQuizAnswerText,
  pictureBoxAspect,
  quizWordLayout,
  OPTION_COLOURS,
  OPTION_VERDICT_COLOURS,
  QuestionPanel,
  QUESTION_ZOOM_MAX,
  QUESTION_ZOOM_MIN,
  QUIZ_PICTURE_HEIGHT,
  shrinkToFit,
} from './quizUtils'

// Quiz fit (Ryan OK 14 Dec 2026): answers that would shrink below this go side by side with the
// question on a wide, landscape quiz (at least SIDE_MIN_WIDTH), else the question's blocks shrink.
const STACKED_MIN_SCALE = 0.8
const SIDE_MIN_WIDTH = 640

export default function MultipleChoiceQuiz({
  task,
  selectedAnswer,
  onSelectAnswer,
  submitted,
  checkPassed,
  disabled,
  showQuestion,
  showResult,
  showCorrectAnswer,
  // Extra content under the options (a poll's "you can change your vote" line).
  footer = null,
  // Poll only: (option, { colour, onDark, id }) => the tile's vote share, which describes it.
  optionExtra = null,
  // Poll only: tick any number of options; selectedAnswer is then a JSON array string.
  multiple = false,
}) {
  const options = task?.options ?? []
  const ticked = multiple ? parsePollChoice(selectedAnswer) : []
  const correctId = task?.check?.type === 'answer_equals' ? task.check.value : null
  const revealAnswers = showCorrectAnswer && submitted && disabled && correctId
  const correctOption = options.find((o) => o.id === correctId)
  const locked = disabled || (submitted && checkPassed)
  const quizRef = React.useRef(null)
  const optionsFrameRef = React.useRef(null)
  const optionsGridRef = React.useRef(null)
  const [optionsScale, setOptionsScale] = React.useState(1)
  const entrance = useChoiceEntrance()
  // Unique per rendered copy: a tutor sees many student windows of the same task at once, so
  // the verdict ids (aria-describedby) cannot come from the task and option ids alone.
  const instanceId = React.useId()

  // Options render in the order the lesson author wrote them. They are shuffled once, by
  // the authoring agent, when the lesson is written; shuffling again per mount gave every
  // student in the room a different order, which is why neither the colour nor the letter
  // could be used to refer to an answer out loud.
  const displayedOptions = options

  // Picture answer options (request 128): equal cards in a grid (2 or 3 side by side, 4 as
  // 2x2, one column in a frame under 480px, see run() below and index.css). Never on a poll. An
  // option with no picture is drawn as a normal word card in the same grid; more than 4 options
  // (a validation error) still all show, in more rows.
  const pictureMode = !multiple && task?.quizType !== 'poll' && quizHasPictureOptions(task)
  const pictureColumns = options.length === 3 ? 3 : 2
  const long = options.some((o) => normalizeQuizAnswerText(o.text ?? '').length > 40)
  const scripts = options.every(
    (o) => isScratchMarkdown(o.text ?? '') && hasFencedCodeBlock(o.text)
  )

  React.useLayoutEffect(() => {
    const quiz = quizRef.current
    const container = optionsFrameRef.current
    const content = optionsGridRef.current
    if (!quiz || !container || !content) return undefined
    const question = quiz.querySelector(':scope > .quiz-question')
    const body = question?.querySelector('.quiz-question-body')

    // A rising option (entrance) is translated down, which scrollHeight counts as overflow;
    // measure at rest (an !important declaration outranks the animation without restarting it).
    // `running` guards against re-entry: our own writes (columns, scale) can resize the frame.
    let running = false
    const run = () => {
      if (running) return
      running = true
      try {
        fit()
      } finally {
        running = false
      }
    }
    const setScale = (scale) => {
      content.style.setProperty('--quiz-option-scale', String(scale))
      setOptionsScale(scale)
    }
    // An option's own text scrolls sideways rather than spilling (unbroken code), so check each
    // one too: shrink before falling back to a scroll. While fitting, words never break
    // (data-quiz-fitting, index.css), so a word too long for its tile shrinks the tiles first.
    const overflowing = () =>
      content.scrollHeight > container.clientHeight + 1 ||
      content.scrollWidth > container.clientWidth + 1 ||
      Array.from(content.querySelectorAll('.quiz-option-text')).some(
        (text) => text.scrollWidth > text.clientWidth + 1
      )
    // Fits the answers to their frame; the scale they fit at, or 0 when they cannot.
    const fitOptions = (side) => {
      // Picture cards go to one column when the frame is narrow (index.css), with hysteresis
      // (nextPictureNarrow) so a frame whose width follows the layout cannot flip back and
      // forth. Set on the DOM before measuring, so the fit below sees the final layout and
      // nothing re-renders.
      if (pictureMode)
        content.toggleAttribute(
          'data-picture-narrow',
          nextPictureNarrow(content.hasAttribute('data-picture-narrow'), container.clientWidth)
        )
      else {
        // Word tiles: columns follow the frame and screen width (quizWordLayout), set before the fit.
        const wasWide = content.dataset.quizWide === 'true'
        const width = container.clientWidth
        const screenWide = window.innerWidth >= 900
        const fitHints = { scripts, side }
        const layout = quizWordLayout(
          content.children.length,
          width,
          wasWide,
          long,
          screenWide,
          fitHints
        )
        content.dataset.quizWide = String(layout.wide)
        content.dataset.quizCols = String(layout.cols)
        content.style.setProperty('--quiz-cols', String(layout.cols))
        // The row cap follows the fit scale, else rows stay tall and the last tiles are cut off.
        if (layout.rowMax) {
          content.style.setProperty('--quiz-row-max', `${layout.rowMax}px`)
          content.style.setProperty(
            '--quiz-row-cap',
            `calc(${layout.rowMax}px * var(--quiz-option-scale, 1))`
          )
        } else {
          content.style.removeProperty('--quiz-row-max')
          content.style.removeProperty('--quiz-row-cap')
        }
      }
      const options = Array.from(content.children)
      options.forEach((option) => option.style.setProperty('transform', 'none', 'important'))
      container.style.minHeight = '0px'
      content.setAttribute('data-quiz-fitting', '')
      try {
        const scale = shrinkToFit({ setScale, isOverflowing: overflowing })
        if (!overflowing()) return scale
        // Too tall even at the smallest size: frame = tiles' height, so the pane scrolls to them.
        if (content.scrollHeight > container.clientHeight + 1)
          container.style.minHeight = `${content.scrollHeight}px`
        return 0
      } finally {
        options.forEach((option) => option.style.removeProperty('transform'))
        content.removeAttribute('data-quiz-fitting')
      }
    }
    // As it always was first: question above answers, at full size. Answers that would shrink
    // past STACKED_MIN_SCALE go beside the question on a wide, landscape quiz, whose Scratch
    // blocks then shrink to its column; elsewhere the blocks shrink first, then the answers. Both
    // are decided from the stacked layout each time, so the choice cannot flip back and forth.
    // Feedback shown in the page over a stacked quiz never swaps the layout: it stays stacked
    // while the answers fit at all (the strip above it, or the tutor's verdict under it).
    const fit = () => {
      const zoomTo = (zoom) => quiz.style.setProperty('--quiz-question-zoom', String(zoom))
      const keep = quiz.getAttribute('data-quiz-layout') !== 'side' && feedbackShown(quiz)
      quiz.setAttribute('data-quiz-layout', 'stacked')
      zoomTo(QUESTION_ZOOM_MAX)
      const scale = fitOptions(false)
      if (scale >= STACKED_MIN_SCALE || (keep && scale) || !body) return
      const side = quiz.clientWidth >= SIDE_MIN_WIDTH && quiz.clientWidth > quiz.clientHeight
      quiz.setAttribute('data-quiz-layout', side ? 'side' : 'stacked')
      container.style.minHeight = '0px'
      const tooTall = side
        ? () => body.scrollHeight > body.clientHeight + 1
        : () => (setScale(STACKED_MIN_SCALE), overflowing())
      for (let zoom = QUESTION_ZOOM_MAX; zoom > QUESTION_ZOOM_MIN && tooTall();)
        zoomTo((zoom = Math.max(QUESTION_ZOOM_MIN, Math.round((zoom - 0.1) * 100) / 100)))
      fitOptions(side)
    }

    run()
    // A picture card is as wide as its picture's shape, which is only known once the image
    // loads (or fails, and 4:3 words take its place): record the shape on its box, then fit
    // again, a frame later so a failed picture's words have rendered. load/error do not
    // bubble, so capture.
    let refitFrame = null
    const refitOnPicture = pictureMode
      ? (event) => {
          const img = event?.target
          const box = img?.parentElement
          if (img?.tagName === 'IMG' && box?.hasAttribute('data-picture-box')) {
            const aspect =
              event.type === 'load' ? pictureBoxAspect(img.naturalWidth, img.naturalHeight) : null
            if (aspect) box.style.setProperty('--quiz-picture-aspect', String(aspect))
            else box.style.removeProperty('--quiz-picture-aspect')
          }
          if (typeof requestAnimationFrame !== 'function') return run()
          if (refitFrame === null)
            refitFrame = requestAnimationFrame(() => {
              refitFrame = null
              run()
            })
        }
      : null
    if (refitOnPicture) {
      content.addEventListener('load', refitOnPicture, true)
      content.addEventListener('error', refitOnPicture, true)
    }
    const stopPictureRefit = () => {
      if (!refitOnPicture) return
      if (refitFrame !== null) cancelAnimationFrame(refitFrame)
      content.removeEventListener('load', refitOnPicture, true)
      content.removeEventListener('error', refitOnPicture, true)
    }
    if (typeof ResizeObserver === 'undefined') return stopPictureRefit
    // Observe only the frame: the grid is what we resize, and font-size changes affect
    // layout, so observing it would re-trigger this observer on our own writes.
    const observer = new ResizeObserver(run)
    observer.observe(container)
    // The question too: a picture or blocks drawn late change what fits beside or above it.
    if (question) observer.observe(question)
    return () => {
      observer.disconnect()
      stopPictureRefit()
    }
  }, [displayedOptions, pictureMode, long, scripts])

  return (
    <div ref={quizRef} className="quiz-choice">
      {showQuestion && <QuestionPanel task={task} />}
      <div ref={optionsFrameRef} style={s.optionsFrame} className="quiz-options-frame">
        <div
          ref={optionsGridRef}
          style={pictureMode ? { ...s.options, ...s.pictureOptions } : s.options}
          className={pictureMode ? 'quiz-picture-grid' : 'quiz-word-grid'}
          data-picture-columns={pictureMode ? pictureColumns : undefined}
          role={multiple ? 'group' : 'radiogroup'}
          aria-label={task?.title ?? 'Quiz options'}
        >
          {displayedOptions.map((option, index) => {
            const active = multiple ? ticked.includes(option.id) : selectedAnswer === option.id
            const isCorrect = revealAnswers && option.id === correctId
            const isWrong = revealAnswers && active && option.id !== correctId
            const marked = active || isCorrect || isWrong // filled with colour, white words
            // Decoration by position; a verdict only once the answer has been submitted.
            // OPTION_COLOURS holds no success or error hue, so a selected card can never
            // be mistaken for a judged one.
            const colour = OPTION_COLOURS[index % OPTION_COLOURS.length]
            const verdict = isCorrect
              ? OPTION_VERDICT_COLOURS.correct
              : isWrong
                ? OPTION_VERDICT_COLOURS.wrong
                : null

            const bg = verdict ? verdict.background : active ? colour.active : colour.background
            const border = verdict ? verdict.border : colour.border
            const textColour = verdict ? verdict.text : active ? '#fff' : colour.text
            // A picture option's words are its caption; outside picture mode (a poll, say) a
            // stray picture option is named by its alt text rather than left blank.
            // A word option (no picture) is unchanged: its text as it always was.
            const optionText = normalizeQuizAnswerText(
              !optionHasPicture(option) || pictureMode
                ? option.text
                : option.text || quizOptionDescription(option)
            )
            const usesBlockMarkdown = hasFencedCodeBlock(optionText)
            const usesScratchMarkdown = isScratchMarkdown(optionText)
            const chooseOption = () => {
              if (locked) return
              if (multiple) {
                onSelectAnswer?.(
                  encodePollChoice(
                    active ? ticked.filter((id) => id !== option.id) : [...ticked, option.id]
                  )
                )
              } else onSelectAnswer?.(option.id)
            }

            const optionEntrance = entrance(index)
            const onKeyDown = (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                chooseOption()
              }
            }

            if (pictureMode && optionHasPicture(option)) {
              const caption = optionText.trim()
              // The badge: ● on the chosen card; ✓ and ✗ only for a revealed verdict, so a
              // wrong pick never wears a tick.
              const badge = isWrong ? '✗' : isCorrect ? '✓' : active ? '●' : null
              const ring = verdict ? verdict.border : colour.active
              // The verdict in words for screen readers (the tick and colour are aria-hidden).
              const verdictWords = isWrong
                ? 'Your answer, incorrect'
                : isCorrect && active
                  ? 'Your answer, correct'
                  : isCorrect
                    ? 'Correct answer'
                    : active && submitted
                      ? 'Your answer'
                      : null
              const verdictId = `quiz-picture-verdict-${instanceId}-${option.id}`
              return (
                <div
                  key={option.id}
                  role="radio"
                  aria-checked={active}
                  aria-disabled={locked || undefined}
                  aria-label={quizOptionAriaLabel(option)}
                  aria-describedby={verdictWords ? verdictId : undefined}
                  tabIndex={locked ? -1 : 0}
                  className={optionEntrance.className}
                  style={{
                    ...s.pictureOption,
                    borderColor: verdict ? verdict.border : colour.border,
                    background: active && !verdict ? colour.background : '#fff',
                    ...(marked
                      ? {
                          boxShadow: `inset 0 0 0 4px ${ring}, 0 6px 18px rgba(17, 24, 39, 0.18)`,
                          zIndex: 2,
                        }
                      : {}),
                    ...optionEntrance.style,
                  }}
                  onClick={chooseOption}
                  onKeyDown={onKeyDown}
                >
                  <div style={s.pictureRow}>
                    {/* The letter and the tick sit in their own column, never over the
                        picture (a "Which Corner?" picture has its answer in a corner). */}
                    <div style={s.pictureSide}>
                      <span style={{ ...s.pictureOptionId, background: colour.active }}>
                        {option.id}
                      </span>
                      {badge && (
                        <span
                          data-testid="quiz-picture-tick"
                          aria-hidden="true"
                          style={{ ...s.pictureTick, background: ring }}
                        >
                          {badge}
                        </span>
                      )}
                    </div>
                    <div style={s.pictureBox} data-picture-box="">
                      <QuizOptionPicture option={option} height={QUIZ_PICTURE_HEIGHT} />
                    </div>
                  </div>
                  {caption && (
                    <div className="quiz-option-text" style={s.pictureCaption}>
                      <InlineMarkdown content={caption} />
                    </div>
                  )}
                  {verdictWords && (
                    <span id={verdictId} className="quiz-visually-hidden">
                      {verdictWords}
                    </span>
                  )}
                </div>
              )
            }

            const extraId = `quiz-option-extra-${instanceId}-${option.id}`
            const look = { colour: colour.active, onDark: marked, id: extraId }
            const extra = optionExtra?.(option, look)
            return (
              <div
                key={option.id}
                role={multiple ? 'checkbox' : 'radio'}
                aria-checked={active}
                aria-disabled={locked || undefined}
                aria-describedby={extra ? extraId : undefined}
                data-option-extra={extra ? '' : undefined}
                tabIndex={locked ? -1 : 0}
                className={['quiz-word-option', optionEntrance.className].filter(Boolean).join(' ')}
                style={{
                  background: bg,
                  borderColor: border,
                  color: textColour,
                  ...(marked ? s.optionActive : {}),
                  ...optionEntrance.style,
                }}
                onClick={chooseOption}
                onKeyDown={onKeyDown}
              >
                <span
                  className="quiz-word-option__id"
                  style={{
                    background: marked ? 'rgba(255,255,255,0.22)' : colour.active,
                  }}
                >
                  {multiple && active ? '\u2713' : option.id}
                </span>
                <div
                  className="quiz-option-text"
                  style={{ ...s.optionText, ...(usesScratchMarkdown ? s.scratchOptionText : {}) }}
                >
                  {usesScratchMarkdown ? (
                    <ScratchQuizOptionContent kind={usesBlockMarkdown ? 'stack' : 'inline'}>
                      {usesBlockMarkdown ? (
                        <MarkdownRenderer
                          content={optionText}
                          textScale={1.2}
                          inheritColor={marked}
                        />
                      ) : (
                        <span style={marked ? s.markdownOnDark : undefined}>
                          <InlineMarkdown content={optionText} />
                        </span>
                      )}
                    </ScratchQuizOptionContent>
                  ) : usesBlockMarkdown ? (
                    <MarkdownRenderer
                      content={optionText}
                      textScale={1.2 * optionsScale}
                      inheritColor={marked}
                    />
                  ) : (
                    <span style={marked ? s.markdownOnDark : undefined}>
                      <InlineMarkdown content={optionText} />
                    </span>
                  )}
                </div>
                {extra}
              </div>
            )
          })}
        </div>
      </div>
      {revealAnswers && !checkPassed && (
        <div className="quiz-correct-note">
          Correct answer:{' '}
          {optionHasPicture(correctOption) && (
            <QuizOptionPicture
              option={correctOption}
              size={40}
              decorative
              style={{ display: 'inline-flex', verticalAlign: 'middle', marginRight: 6 }}
            />
          )}
          <span className="quiz-correct-note__answer">
            {/* A caption is Markdown, as on the card; a picture's alt text or id is plain words. */}
            {optionHasPicture(correctOption) && !quizOptionHasCaption(correctOption) ? (
              quizOptionLabel(correctOption)
            ) : (
              <InlineMarkdown content={normalizeQuizAnswerText(correctOption?.text ?? correctId)} />
            )}
          </span>
        </div>
      )}
      {showResult && submitted && (
        <CheckFeedbackBanner
          passed={checkPassed}
          failureMessage="Wrong answer, try again."
          suggestion={getMultipleChoiceSuggestion(task, selectedAnswer)}
        />
      )}
      {footer}
    </div>
  )
}

// As index.css finds the slot: a sibling of the quiz or of any box holding it.
function feedbackShown(quiz) {
  let box = quiz.parentElement
  while (box && !box.querySelector(':scope > .quiz-feedback-slot')) box = box.parentElement
  const strip = box?.querySelector(':scope > .quiz-feedback-slot > *')
  return !!(strip || quiz.querySelector(':scope > .check-feedback-popup'))
}

function quizOptionHasCaption(option) {
  return typeof option?.text === 'string' && option.text.trim() !== ''
}

function hasFencedCodeBlock(content) {
  return /(^|\n)```/.test(content)
}

function isScratchMarkdown(content) {
  return /`scratch:|```scratch\b/i.test(content)
}

function ScratchQuizOptionContent({ kind, children }) {
  const preferredScale = 1.5
  const frameRef = React.useRef(null)
  const contentRef = React.useRef(null)
  const scaleRef = React.useRef(preferredScale)
  const [scale, setScale] = React.useState(preferredScale)
  scaleRef.current = scale

  React.useLayoutEffect(() => {
    const measure = () => {
      const frame = frameRef.current
      const content = contentRef.current
      if (!frame || !content) return

      const rect = content.getBoundingClientRect()
      const currentScale = scaleRef.current || 1
      const contentWidth = rect.width / currentScale
      const contentHeight = rect.height / currentScale
      const nextScale = fitScratchQuizScale({
        preferredScale,
        availableWidth: frame.clientWidth,
        availableHeight: frame.parentElement?.parentElement?.clientHeight ?? 0,
        contentWidth,
        contentHeight,
      })
      setScale((current) => (Math.abs(current - nextScale) < 0.01 ? current : nextScale))
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    if (frameRef.current) observer.observe(frameRef.current)
    if (contentRef.current) observer.observe(contentRef.current)
    if (frameRef.current?.parentElement) observer.observe(frameRef.current.parentElement)
    return () => observer.disconnect()
  }, [preferredScale])

  return (
    <div ref={frameRef} style={s.scratchOptionText}>
      <div
        ref={contentRef}
        style={{
          ...s.scratchOptionScale,
          // Inline Scratch uses an em-based font while fenced blocks use 13px.
          // Normalise the quiz wrapper so both forms share the same base size
          // before the responsive scale is applied.
          ...(kind === 'inline' ? { fontSize: `${13 / 0.82}px` } : {}),
          transform: `scale(${scale})`,
        }}
        data-scratch-quiz-scale={kind}
      >
        {children}
      </div>
    </div>
  )
}

function getMultipleChoiceSuggestion(task, selectedAnswer) {
  if (checkPassedFromTask(task, selectedAnswer)) return ''
  const option = task?.options?.find((o) => o.id === selectedAnswer)
  return String(
    option?.feedback ?? option?.hint ?? task?.feedback ?? task?.check?.hint ?? ''
  ).trim()
}

function checkPassedFromTask(task, selectedAnswer) {
  return task?.check?.type === 'answer_equals' && task.check.value === selectedAnswer
}
