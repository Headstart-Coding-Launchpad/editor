import StudentWorkspace from './StudentWorkspace.jsx'
import BuilderWorkspace from './BuilderWorkspace.jsx'
import CheckEditor from './CheckEditor.jsx'
import TeacherLiveView from './TeacherLiveView.jsx'
import { scrollLayoutStyles } from '../sharedStyles.js'
import { defineUiModule } from '../defineModule.js'
import definition from './definition.js'

// Pure data and hooks live in ./definition.js; this file adds the UI half.
const robloxModule = defineUiModule(definition, {
  StudentWorkspace,
  BuilderWorkspace,
  CheckEditor,
  TeacherLiveView,
  getLayoutStyles: () => scrollLayoutStyles,
  runtime: null,
})

export default robloxModule
