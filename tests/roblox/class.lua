local bad, good = 0, 0
local function has(what, text, want) if string.find(text or "", want, 1, true) then good += 1 else bad += 1 print("FAIL " .. what .. ": want '" .. want .. "' in: " .. tostring(text)) end end
local function lacks(what, text, want) if string.find(text or "", want, 1, true) then bad += 1 print("FAIL " .. what .. ": '" .. want .. "' is in: " .. tostring(text)) else good += 1 end end
local function eq(what, got, want) if got == want then good += 1 else bad += 1 print("FAIL " .. what .. ": got " .. tostring(got) .. " want " .. tostring(want)) end end
local ME = "sessions/race/students/kid"
local function me(key) return GET(ME .. "/" .. key) end
local START = "local sign = script.Parent\n\n"
SET("robloxCodes/KMTR", { sessionKey = "race", lessonId = "race", live = { state = "active", taskId = 1, paused = false }, lesson = "x" })
DB.robloxCodes.KMTR.lesson = TEXTS({ id = "race", title = "Race", studio = { folder = "Race", starter = {
	{ class = "Part", name = "Start Line", props = { { name = "Size", type = "Vector3", value = { 10, 1, 2 } } }, children = { { class = "Script", name = "CountdownScript", source = START } } } } },
	badges = {}, tasks = {
	{ id = 1, title = "Count down", label = "Task 1 of 3", screen = "studio", steps = { { text = "Open it" }, { text = "Type", code = "for count = 3, 1, -1 do" }, { text = "Press Play" } }, checkedSteps = { 2 },
		checks = { { kind = "line", name = "CountdownScript", parent = "Start Line", line = "for count = 3, 1, -1 do", hint = "Your loop needs `three` numbers." },
			{ kind = "property", class = "Part", name = "Start Line", property = "Size", type = "Vector3", ["not"] = { { 10, 1, 2 } }, within = 0.05, hint = "Make it longer." } } },
	{ id = 2, title = "Watch", label = "Task 2 of 3", screen = "watch" },
	{ id = 3, title = "Play", label = "Task 3 of 3", screen = "studio", steps = { { text = "Play" } } },
	{ id = 4, title = "Again", label = "Extra", screen = "studio", steps = { { text = "Type" } }, checks = { { kind = "line", name = "CountdownScript", line = "nope()" } } },
	{ id = 5, title = "More", label = "Extra", screen = "studio", steps = { { text = "Type" } }, checks = { { kind = "line", name = "CountdownScript", line = "nope()" } } } } })
RUN(1)
for _, i in ipairs(WIDGET:GetDescendants()) do if i.ClassName == "TextBox" then boxes = (boxes or 0) + 1 end end
panel.inputs.code, panel.inputs.name = "KMTR", "Mia"
PRESS("Join") RUN(2)
has("build", SCREEN(), "Build the start")
PRESS("Build the start") RUN(4)
has("check button", SCREEN(), "Check my work")
lacks("no done button", SCREEN(), "I've done it")
local script = workspace:FindFirstChild("Race"):FindFirstChild("Start Line"):FindFirstChild("CountdownScript")
eq("script sent", GET(ME .. "/currentFiles/Start Line › CountdownScript"), START)
eq("nothing open", me("currentActiveFile"), nil)

STUDIO.ActiveScript = script RUN(2)
eq("open script", me("currentActiveFile"), "Start Line › CountdownScript")
local other = Instance.new("Script") other.Name = "Secret plans" other.Source = "print('secret')" other.Parent = workspace
STUDIO.ActiveScript = other RUN(3)
eq("another script", me("currentActiveFile"), "another script")
lacks("its words stay here", TEXTS(DB.sessions), "secret") lacks("its name stays here", TEXTS(DB.sessions), "Secret")
STUDIO.ActiveScript = script

-- typing on and on: a write now and then, not one per key
local before = #LOG
for i = 1, 40 do script.Draft = START .. string.rep("x", i) RUN(0.5) end
eq("not a write per key", #LOG - before < 8, true)
RUN(4) eq("live source, not saved", GET(ME .. "/currentFiles/Start Line › CountdownScript"), START .. string.rep("x", 40))
before = #LOG RUN(12) eq("quiet when nothing changes", #LOG - before < 2, true)

-- a typo
script.Draft = START .. "print('hi'" RUN(3) PRESS("Check my work") RUN(2)
has("typo", SCREEN(), "Line 3 has a typo. Look for a missing bracket or quote.")
eq("tutor: error", me("lastRunStatus"), "error") has("tutor: words", me("lastRunError"), "Line 3 has a typo") eq("tutor: failed", me("checkPassed"), false)
eq("hint source", me("studentHint").source, "check") eq("streak 1", me("studentHint").failStreak, 1)
local tries = GET("sessions/race/attemptLog/kid/1") local n = 0 for _, t in pairs(tries) do n += 1 eq("try", t.passed, false) eq("try number", t.attemptNumber, 1) lacks("no script in the log", TEXTS(t), "print") end eq("one try", n, 1)
PRESS("Check my work") RUN(2) n = 0 for _, t in pairs(GET("sessions/race/attemptLog/kid/1")) do n += 1 eq("retry", t.retries, 1) end eq("same try", n, 1)

-- wrong, then the lesson's hint
script.Draft = START .. "for count = 3, 1 do\nend" RUN(3) PRESS("Check my work") RUN(2)
has("hint", SCREEN(), "Your loop needs ") has("hint code", SCREEN(), '<font face="RobotoMono" size="17"') lacks("no raw mark", SCREEN(), "<c>") eq("tutor sees it", me("studentHint").text, "Your loop needs `three` numbers.") eq("status", me("lastRunStatus"), "success") eq("no error now", me("lastRunError"), nil)
-- the tutor's hint goes over it, then Check puts it away
SET(ME .. "/teacherHint", { text = "Look at line 3", taskId = "1", at = 5 }) RUN(20)
has("tutor hint", SCREEN(), "Look at line 3") lacks("over the result", SCREEN(), "Your loop needs") eq("told", me("studentHint").source, "override")
OFFLINE = true PRESS("Check my work") RUN(2)
has("result over it", SCREEN(), "Your loop needs") lacks("tutor's gone", SCREEN(), "Look at line 3")
RUN(20) has("banner", SCREEN(), "No internet") OFFLINE = false RUN(40)
eq("sent later", me("studentHint").source, "check") n = 0 for _, t in pairs(GET("sessions/race/attemptLog/kid/1")) do n += 1 end eq("two tries", n, 2)

-- right line, second check: the part
script.Draft = START .. "for count = 3,1,-1 do\n sign.Text = count\nend" RUN(3) PRESS("Check my work") RUN(2)
has("second hint", SCREEN(), "Make it longer.")
script.Parent.Size = Vector3.new(20, 1, 2) RUN(3)
PRESS("Check my work") RUN(2)
has("Correct", SCREEN(), "Correct!") has("Done", SCREEN(), "✓ Done") eq("passed", me("checkPassed"), true) eq("no hint", me("studentHint"), nil)
eq("tick 2", GET(ME .. "/panelSteps/1/ticks")[2], true) eq("tick 3 is theirs", GET(ME .. "/panelSteps/1/ticks")[3], false) eq("doneAt", GET(ME .. "/panelSteps/1/doneAt") ~= nil, true)

-- the class moves on to a slide: as setTaskId clears
local function move(id) for _, k in ipairs({ "checkPassed", "lastRunStatus", "lastRunError", "studentHint", "teacherHint", "currentFiles", "currentActiveFile", "needsHelp" }) do SET(ME .. "/" .. k, nil) end SET("robloxCodes/KMTR/live/taskId", id) end
move(2) RUN(30)
eq("no scripts on a slide", me("currentFiles"), nil) eq("no open script", me("currentActiveFile"), nil)
script.Draft = script.Draft .. "\nprint('later')" RUN(10) eq("still none", me("currentFiles"), nil)
move(3) RUN(30) has("no check: done", SCREEN(), "I've done it") has("scripts again", GET(ME .. "/currentFiles/Start Line › CountdownScript"), "later")
move(1) RUN(30) has("back: still Correct", SCREEN(), "Correct!") eq("no stale hint", me("studentHint"), nil)
SET("robloxCodes/KMTR/live/paused", true) RUN(30) has("pause", SCREEN(), "Eyes on your tutor")
SET("robloxCodes/KMTR/live/paused", false) SET("robloxCodes/KMTR/live/state", "sandbox") RUN(30) eq("no scripts in sandbox", me("currentFiles"), nil)
-- the tries cannot be read for one check: nothing is remembered from that
SET("robloxCodes/KMTR/live/state", "active") move(4) RUN(30)
SET("sessions/race/attemptLog/kid/4", { a = { attemptNumber = 1 }, b = { attemptNumber = 2 } })
local http, READS, FAIL = game:GetService("HttpService"), 0, false
local request = http.RequestAsync
function http:RequestAsync(o)
	if o.Method == "GET" and string.find(o.Url, "students/kid.json", 1, true) then READS += 1 end
	if FAIL and o.Method == "GET" and string.find(o.Url, "attemptLog/kid/4.json", 1, true) then return { Success = false, StatusCode = 500, Body = "null" } end
	return request(self, o)
end
local function highest(id) local top = 0 for _, t in pairs(GET("sessions/race/attemptLog/kid/" .. id)) do top = math.max(top, t.attemptNumber) end return top end
FAIL = true PRESS("Check my work") RUN(3) FAIL = false
script.Draft = script.Draft .. "\nprint(1)" RUN(3) PRESS("Check my work") RUN(3)
eq("counted again", highest(4), 4)

-- two checks before the first has counted
move(5) RUN(30)
PRESS("Check my work") script.Draft = script.Draft .. "\nprint(2)" PRESS("Check my work") RUN(5)
eq("one at a time", highest(5), 2)

-- the stream starting again sends the whole node: that is news, our own writes are not
local node = STREAMS[#STREAMS - 1]
RUN(10)
local reads = READS
node.MessageReceived:Fire('event: patch\ndata: {"path":"/","data":{"panelSeenAt":1}}')
eq("own write", READS, reads)
node.MessageReceived:Fire('event: put\ndata: {"path":"/","data":{"displayName":"Mia","panelSeenAt":1,"currentFiles":{"a":"b"}}}')
eq("snapshot read", READS, reads + 1)
RUN(2)

-- the tutor points at a line: it arrives, Show me puts the cursor there and selects nothing
script.Draft = "local a = 1\n\nfor i = 1, 3 do\n\tprint(i)\nend"
move(1) RUN(30)
local FILE = "Start Line › CountdownScript"
local function point(id, line, words, more)
	local p = { id = id, file = FILE, line = line, text = words, taskId = "1", at = 7 }
	for k, v in pairs(more or {}) do p[k] = v end
	SET(ME .. "/studentPointer", nil) SET(ME .. "/teacherPointer", p) RUN(21)
end
local function said() return me("studentPointer") or {} end
point("p1", 4, "\tprint(i)")
has("arrives", SCREEN(), "Your tutor says: look here") has("where", SCREEN(), "CountdownScript, line 4") has("over the task", SCREEN(), "Count down")
eq("told", said().state, "shown") eq("for this one", said().to, "p1") eq("line", said().line, 4)
PRESS("•••") RUN(2) eq("under the menu", me("studentPointer"), nil) PRESS("Back") RUN(2) eq("back on", said().state, "shown")
SET("robloxCodes/KMTR/live/paused", true) RUN(25) eq("not in a pause", me("studentPointer"), nil) lacks("eyes", SCREEN(), "look here")
SET("robloxCodes/KMTR/live/paused", false) RUN(25) eq("after it", said().state, "shown")
OPENED, CURSOR = nil, nil PRESS("Show me") RUN(2)
eq("opened", OPENED == script, true) eq("cursor at the end, no selection", CURSOR, "4,10,4,10")
has("after Show me", SCREEN(), "Look at line 4") eq("seen", said().state, "seen") lacks("one button", SCREEN(), "Show me")

-- a line put in above it, and the same words twice: it stays on its own line
script.Draft = "local a = 1\n\nfor i = 1, 3 do\n\tprint(0)\n\tprint(i)\nend" RUN(2)
script.Draft = "local a = 1\n\nfor i = 1, 3 do\n\tprint(0)\n\tprint(i)\n\tprint(i)\nend" RUN(3)
has("moved", SCREEN(), "Look at line 5") eq("tutor: moved", said().line, 5) eq("still seen", said().state, "seen")
script.Draft = "local a = 1\n\nfor i = 1, 3 do\n\tprint(0)\n\tprint(i, 2)\n\tprint(i)\nend" RUN(1)
has("not while they type", SCREEN(), "Look at line 5") RUN(3)
has("changed", SCREEN(), "You changed that line") eq("tutor: changed", said().state, "changed") eq("which", said().line, 5)
RUN(8) lacks("then it goes", SCREEN(), "You changed that line") has("the task is back", SCREEN(), "Count down")

-- Got it, which is for good; a Studio that will not open the script
NO_OPEN = true point("p2", 1, "local a = 1") PRESS("Show me") RUN(2)
has("says where to look", SCREEN(), "Open CountdownScript, line 1") NO_OPEN = false
PRESS("Got it") RUN(2) lacks("got it", SCREEN(), "line 1") eq("done", said().state, "done") RUN(30) lacks("stays away", SCREEN(), "Look at")

-- a blank line, typed on; one already changed when it gets here; another task's; Stop pointing
point("p3", 2, "", { above = "local a = 1", gap = 1 }) has("blank", SCREEN(), "empty line")
script.Draft = string.gsub(script.Draft, "\n\n", "\nlocal b = 2\n") RUN(4) eq("blank changed", said().state, "changed")
point("p4", 2, "") eq("changed before it came", said().state, "changed") lacks("nothing to say", SCREEN(), "changed that line")
point("p5", 1, "local a = 1", { taskId = "4" }) lacks("another task", SCREEN(), "look here") eq("no answer", me("studentPointer"), nil)
point("p6", 1, "local a = 1") has("on", SCREEN(), "look here")
SET(ME .. "/teacherPointer", nil) SET(ME .. "/studentPointer", nil) RUN(25) lacks("stopped", SCREEN(), "look here") eq("nothing left", me("studentPointer"), nil)

-- the class moves on, then a rejoin finds what was seen
point("p7", 1, "local a = 1") PRESS("Show me") RUN(2)
PRESS("•••") PRESS("Leave class") RUN(3) eq("seen is kept", said().state, "seen")
panel.inputs.code = "KMTR" PRESS("Join") RUN(5) has("rejoined", SCREEN(), "Look at line 1")
SET(ME .. "/teacherPointer", nil) SET(ME .. "/studentPointer", nil) move(3) RUN(30) lacks("next task", SCREEN(), "Look at") eq("clean", me("studentPointer"), nil)

print(good .. " good, " .. bad .. " bad, " .. (ERRORS or 0) .. " errors")
