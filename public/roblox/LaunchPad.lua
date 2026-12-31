-- LaunchPad panel for Roblox Studio (Headstart Coding).
-- Join today's class with a 4-letter code, then follow the steps beside your game.
--
-- The data it shares with the website: docs/architecture/roblox-panel.md.
-- What it sends: the first name you type, your ticks, "I've done it", "Help", your quiz answers
-- (as you type them) and that your tutor's hint is on screen, under its own throwaway sign-in. It
-- reads the badges your tutor gives, and the class's names only for the class's own badge slide. It
-- never sends your Roblox name, your scripts or anything else about your place or PC. It never
-- runs code it gets from the internet.
--
-- One file, in five parts: core (no side effects), net, studio, ui, main.

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")

-- The plugin does nothing inside Play (or Run).
do
	local known, editing = pcall(function()
		return game:GetService("StudioTestService").EditModeActive
	end)
	if RunService:IsRunning() or (known and editing == false) then
		return
	end
end

-- The public web settings the live site already ships in its JavaScript.
local API_KEY = "AIzaSyBvOjjYfxBFHW1Bh5omSbwnXo-NJHpqnFI"
local DATABASE = "https://headstartcoding-repl-default-rtdb.europe-west1.firebasedatabase.app"
-- Raise with every change children should get; the website asks for at least MIN_PANEL_VERSION.
local PANEL_VERSION = "1.2"

local HEARTBEAT = 15 -- seconds
local DRAFT_QUIET = 1.5 -- after the last key, the tutor sees what is typed so far
local POLL_STREAMING = 20 -- how often to ask anyway while the live stream works
local POLL_ALONE = 3 -- how often to ask when it does not
local FULL_READ = 60
local STREAM_RETRY = 30
local AWARD_SHOWN = 3.1 -- how long a new badge's card stays up, as on the website
local STREAM_RENEW = 45 * 60 -- a stream carries a sign-in that lasts an hour

-- Written as JSON null (a Lua table cannot hold nil).
local NULL = "lp-null-" .. HttpService:GenerateGUID(false)
local NOW = { [".sv"] = "timestamp" }

----------------------------------------------------------------------------------------------
-- core: plain functions, no Studio and no network
----------------------------------------------------------------------------------------------

local core = {}

core.CODE_LETTERS = "BCDFGHJKLMNPRSTVWXZ"
core.NAME_MAX = 30
core.DRAFT_MAX = 1000
core.ANSWER_MAX = 5000

function core.normalizeCode(text)
	local code = string.gsub(string.upper(tostring(text or "")), "[%s%-]", "")
	if #code ~= 4 then
		return nil
	end
	for i = 1, 4 do
		if not string.find(core.CODE_LETTERS, string.sub(code, i, i), 1, true) then
			return nil
		end
	end
	return code
end

function core.trim(text)
	return string.match(tostring(text or ""), "^%s*(.-)%s*$")
end

-- At most `max` characters as the database counts them, never cutting one in half.
function core.cut(text, max)
	local out, used = {}, 0
	local ok = pcall(function()
		for _, point in utf8.codes(text) do
			local size = point > 0xFFFF and 2 or 1
			if used + size > max then
				break
			end
			used = used + size
			table.insert(out, utf8.char(point))
		end
	end)
	if not ok then
		return ""
	end
	return table.concat(out)
end

function core.cleanName(text)
	local name = string.gsub(tostring(text or ""), "%c", " ")
	name = string.gsub(name, "%s+", " ")
	return core.cut(core.trim(name), core.NAME_MAX)
end

-- True when version "1.9" is older than "1.10".
function core.older(version, than)
	local has, needs = {}, {}
	for number in string.gmatch(tostring(version or ""), "%d+") do
		table.insert(has, tonumber(number))
	end
	for number in string.gmatch(tostring(than or ""), "%d+") do
		table.insert(needs, tonumber(number))
	end
	for i = 1, #needs do
		local mine = has[i] or 0
		if mine ~= needs[i] then
			return mine < needs[i]
		end
	end
	return false
end

local function str(value)
	return type(value) == "string" and value or nil
end

local function list(value)
	return type(value) == "table" and value or {}
end

function core.findTask(lesson, taskId)
	if type(lesson) ~= "table" or taskId == nil then
		return nil
	end
	for index, task in ipairs(list(lesson.tasks)) do
		if type(task) == "table" and tostring(task.id) == tostring(taskId) then
			return task, index, #lesson.tasks
		end
	end
	return nil
end

-- panelSteps comes back as a map, or as a list when the task ids are small numbers
-- (then task n is at position n + 1).
function core.stepsRecord(panelSteps, taskId)
	if type(panelSteps) ~= "table" then
		return nil
	end
	local found = panelSteps[tostring(taskId)]
	local number = tonumber(taskId)
	if found == nil and number and type((next(panelSteps))) == "number" then
		found = panelSteps[number + 1]
	end
	return type(found) == "table" and found or nil
end

function core.ticks(record, count)
	local saved = record and list(record.ticks) or {}
	local ticks = {}
	for i = 1, count do
		ticks[i] = saved[i] == true
	end
	return ticks
end

function core.folderName(lesson)
	local studio = type(lesson) == "table" and lesson.studio
	if type(studio) ~= "table" or type(studio.starter) ~= "table" or #studio.starter == 0 then
		return nil
	end
	local name = str(studio.folder)
	if not name or name == "" or #name > 100 then
		return nil
	end
	return name
end

-- The tasks shown as the website sends them, besides "studio".
core.SHOWN = { choice = true, answer = true, slide = true, intro = true, moments = true }

-- Which screen the class is on: "build", "ready", "waiting", "eyes", "studio" or one of core.SHOWN.
function core.screen(lesson, live, built)
	if type(live) ~= "table" or type(lesson) ~= "table" then
		return "eyes"
	end
	if live.paused == true or live.state == "sandbox" then
		return "eyes"
	end
	local folder = core.folderName(lesson)
	if live.state == "waiting" then
		if folder == nil then
			return "waiting"
		end
		return built and "ready" or "build"
	end
	local task = core.findTask(lesson, live.taskId)
	if live.state ~= "active" or not task then
		return "eyes"
	end
	if task.screen == "studio" then
		if folder and not built then
			return "build"
		end
		return "studio"
	end
	if core.SHOWN[task.screen] then
		return task.screen
	end
	return "eyes" -- "watch", and anything newer
end

-- How the child's answer to this question stands: "open" (nothing sent), "sent" (not marked yet),
-- "right" or "wrong", and the answer. The tutor's page writes the mark.
function core.quizState(node)
	if type(node) ~= "table" or node.lastRunStatus ~= "submitted" or node.currentAnswer == nil then
		return "open", nil
	end
	local answer = tostring(node.currentAnswer)
	if node.checkPassed == nil then
		return "sent", answer
	end
	return node.checkPassed == true and "right" or "wrong", answer
end

-- The tutor's written hint for the task the class is on, or nil.
function core.tutorHint(node, live)
	local hint = type(node) == "table" and node.teacherHint
	if type(hint) ~= "table" or not str(hint.text) or hint.text == "" or type(live) ~= "table" then
		return nil
	end
	return tostring(hint.taskId) == tostring(live.taskId) and hint or nil
end

-- Lesson words into Roblox rich text ------------------------------------------------------

local SAFE = { ["&"] = "&amp;", ["<"] = "&lt;", [">"] = "&gt;", ['"'] = "&quot;", ["'"] = "&apos;" }

function core.escape(text)
	return (string.gsub(tostring(text), "[&<>\"']", SAFE))
end

local MARKS = {
	b = { '<font color="#6222cc"><b>', "</b></font>" },
	c = {
		'<font face="RobotoMono" size="17" color="#4e1aa3"><mark color="#f0eafa" transparency="0">',
		"</mark></font>",
	},
}
local WHITE_MARKS = { b = { "<b>", "</b>" }, c = { '<font face="RobotoMono">', "</font>" } }

-- The website marks bold with <b> and code with <c>. Any other tag is dropped.
function core.rich(text, white)
	return (string.gsub(text, "<(/?)([^<>]*)>", function(close, mark)
		local pair = (white and WHITE_MARKS or MARKS)[mark]
		return pair and pair[close == "" and 1 or 2] or ""
	end))
end

-- A block's lines: { rich, mark } with mark "•" or "2." for a list item. Plain lines side by side
-- stay one paragraph.
function core.lines(block)
	local rich = str(block.rich) or core.escape(block.text or "")
	local parts = {}
	for line in string.gmatch(rich, "[^\n]+") do
		local mark, rest = string.match(line, "^(•) (.+)$")
		if not mark then
			mark, rest = string.match(line, "^(%d+%.) (.+)$")
		end
		local before = parts[#parts]
		if mark then
			table.insert(parts, { mark = mark, rich = rest })
		elseif before and not before.mark then
			before.rich = before.rich .. "\n" .. line
		else
			table.insert(parts, { rich = line })
		end
	end
	return parts
end

local LITERALS = { ["true"] = true, ["false"] = true, ["nil"] = true }
local KEYWORDS = {}
local WORDS_OF_LUA = "and break continue do else elseif end for function if in local not or repeat return then until while"
for word in string.gmatch(WORDS_OF_LUA, "%a+") do
	KEYWORDS[word] = true
end

-- Lua code in the website's code colours (.hljs in src/index.css).
function core.paint(code)
	code = string.gsub(tostring(code), "\t", "    ")
	local out, at, before = {}, 1, ""
	local function put(words, colour, bold)
		local safe = core.escape(words)
		if bold then
			safe = "<b>" .. safe .. "</b>"
		end
		table.insert(out, colour and '<font color="' .. colour .. '">' .. safe .. "</font>" or safe)
		before = string.match(words, "(%S)%s*$") or before
		at = at + #words
	end
	while at <= #code do
		local comment = string.match(code, "^%-%-%[%[.-%]%]", at) or string.match(code, "^%-%-[^\n]*", at)
		local quoted = string.match(code, '^"[^"\n]*"', at)
			or string.match(code, "^'[^'\n]*'", at)
			or string.match(code, "^`[^`\n]*`", at)
		local number = string.match(code, "^%d[%w%.]*", at)
		-- A minus is part of the number only where nothing is being taken away.
		if not number and (before == "" or string.find("=,({[", before, 1, true)) then
			number = string.match(code, "^%-%d[%w%.]*", at)
		end
		local word = string.match(code, "^[%a_][%w_]*", at)
		if comment then
			put(comment, "#9ca3af")
		elseif quoted then
			put(quoted, "#059669")
		elseif number then
			put(number, "#0284c7")
		elseif word and KEYWORDS[word] then
			put(word, "#7c3aed", true)
		elseif word and LITERALS[word] then
			put(word, "#7c3aed")
		elseif word then
			put(word, string.find(code, "^%s*%(", at + #word) and "#2563eb" or nil)
		else
			put(string.match(code, "^[^%w_\"'`%-]+", at) or string.sub(code, at, at))
		end
	end
	return table.concat(out)
end

-- Badges ("coding moments"): sessions/{key}/badges is { [child] = { [badge] = decision } } --------

-- Everything awarded (to one child, or to anyone), oldest first. `key` is one award: a badge taken
-- back and given again is a new one.
function core.awards(badges, child)
	local awards = {}
	for student, held in pairs(list(badges)) do
		if child == nil or student == child then
			for id, decision in pairs(list(held)) do
				if type(decision) == "table" and decision.status == "awarded" then
					local at = tonumber(decision.decidedAt) or 0
					local key = student .. "/" .. id .. "/" .. tostring(decision.decidedAt)
					table.insert(awards, { key = key, student = student, id = id, at = at, decision = decision })
				end
			end
		end
	end
	table.sort(awards, function(a, b)
		if a.at ~= b.at then
			return a.at < b.at
		end
		return a.key < b.key
	end)
	return awards
end

-- How an award looks, from the lesson's list or (an Admin badge) from the award itself, and its
-- place in that list.
function core.badge(lesson, award)
	local found, rank = nil, math.huge
	for index, badge in ipairs(list(lesson.badges)) do
		if type(badge) == "table" and badge.id == award.id then
			found, rank = badge, index
			break
		end
	end
	found = found or list(award.decision.badge)
	local looks = {
		key = award.key,
		emoji = str(found.emoji) or "🏅",
		title = str(found.title) or award.id,
		blurb = str(found.blurb) or "",
	}
	return looks, rank
end

function core.moments(lesson, badges, child)
	local moments = {}
	for _, award in ipairs(core.awards(badges, child)) do
		table.insert(moments, (core.badge(lesson, award)))
	end
	return moments
end

-- The class wall: { emoji, title, names } per badge, in the tutor's picker order. Never by child.
-- An award whose name is not known yet is left out.
function core.wall(lesson, badges, names)
	local rows, byId = {}, {}
	for _, award in ipairs(core.awards(badges)) do
		local name = names[award.student]
		if name then
			local row = byId[award.id]
			if not row then
				local badge, rank = core.badge(lesson, award)
				row = { id = award.id, rank = rank, emoji = badge.emoji, title = badge.title, names = {} }
				byId[award.id] = row
				table.insert(rows, row)
			end
			if not table.find(row.names, name) then
				table.insert(row.names, name)
			end
		end
	end
	table.sort(rows, function(a, b)
		if a.rank ~= b.rank then
			return a.rank < b.rank
		end
		return a.id < b.id
	end)
	for _, row in ipairs(rows) do
		row.id, row.rank = nil, nil
	end
	return rows
end

function core.optionText(task, id)
	for _, option in ipairs(list(task and task.options)) do
		if type(option) == "table" and option.id == id then
			return str(option.text) or ""
		end
	end
	return nil
end

-- The only things the panel will ever build, whatever the server says.
local PART = {
	Size = "Vector3",
	Position = "Vector3",
	Orientation = "Vector3",
	CFrame = "CFrame",
	Color = "Color3",
	Material = "Enum:Material",
	Transparency = "number",
	Anchored = "boolean",
	CanCollide = "boolean",
	TopSurface = "Enum:SurfaceType",
	BottomSurface = "Enum:SurfaceType",
}
local SPAWN = { Neutral = "boolean", Duration = "number" }
for key, value in pairs(PART) do
	SPAWN[key] = value
end

core.ALLOWED = {
	Folder = {},
	Part = PART,
	SpawnLocation = SPAWN,
	Script = {},
	SurfaceGui = {
		Face = "Enum:NormalId",
		SizingMode = "Enum:SurfaceGuiSizingMode",
		CanvasSize = "Vector2",
		PixelsPerStud = "number",
	},
	TextLabel = {
		Text = "string",
		Font = "Enum:Font",
		Size = "UDim2",
		Position = "UDim2",
		TextColor3 = "Color3",
		TextSize = "number",
		TextScaled = "boolean",
		BackgroundColor3 = "Color3",
		BackgroundTransparency = "number",
	},
	Sparkles = { SparkleColor = "Color3", Enabled = "boolean" },
}

local function numbers(value, count)
	if type(value) ~= "table" or #value ~= count then
		return false
	end
	for i = 1, count do
		local n = value[i]
		if type(n) ~= "number" or n ~= n or math.abs(n) == math.huge then
			return false
		end
	end
	return true
end

local function fits(kind, value)
	if kind == "Vector3" or kind == "Color3" then
		return numbers(value, 3)
	elseif kind == "Vector2" then
		return numbers(value, 2)
	elseif kind == "UDim2" then
		return numbers(value, 4)
	elseif kind == "CFrame" then
		return numbers(value, 12)
	elseif kind == "number" then
		return type(value) == "number" and value == value and math.abs(value) ~= math.huge
	elseif kind == "boolean" then
		return type(value) == "boolean"
	end
	return type(value) == "string" -- text, or an enum item's name
end

-- The starter as a checked tree. Anything not on the list is left out.
function core.plan(nodes, depth, count)
	depth = depth or 1
	count = count or { n = 0 }
	local out = {}
	if depth > 8 then
		return out
	end
	for _, node in ipairs(list(nodes)) do
		if type(node) == "table" and type(node.class) == "string" then
			local allowed = core.ALLOWED[node.class]
			local name = str(node.name)
			if allowed and name and #name <= 100 and count.n < 500 then
				count.n = count.n + 1
				local props = {}
				for _, prop in ipairs(list(node.props)) do
					local key = type(prop) == "table" and str(prop.name)
					local kind = key and allowed[key]
					if kind and fits(kind, prop.value) then
						table.insert(props, { name = key, kind = kind, value = prop.value })
					end
				end
				local source = nil
				if node.class == "Script" then
					source = str(node.source) or ""
				end
				table.insert(out, {
					class = node.class,
					name = name,
					props = props,
					source = source,
					children = core.plan(node.children, depth + 1, count),
				})
			end
		end
	end
	return out
end

----------------------------------------------------------------------------------------------
-- net: anonymous sign-in, REST and the live stream
----------------------------------------------------------------------------------------------

local net = {}

local SIGN_IN_SETTING = "LaunchPadSignIn"
local account = nil -- { uid, token, refresh, expires }

local function send(options)
	local ok, response = pcall(function()
		return HttpService:RequestAsync(options)
	end)
	if not ok then
		return nil
	end
	local data = nil
	pcall(function()
		data = HttpService:JSONDecode(response.Body)
	end)
	return response, data
end

local function encode(value)
	local text = HttpService:JSONEncode(value)
	return (string.gsub(text, '"' .. string.gsub(NULL, "%-", "%%-") .. '"', "null"))
end

local function keep(uid, token, refresh, seconds)
	account = { uid = uid, token = token, refresh = refresh, expires = os.time() + (tonumber(seconds) or 3600) }
	plugin:SetSetting(SIGN_IN_SETTING, { uid = uid, refresh = refresh })
end

-- Returns true, or false and "offline".
function net.signIn(force)
	if account and not force and os.time() < account.expires - 300 then
		return true
	end
	local saved = account or plugin:GetSetting(SIGN_IN_SETTING)
	if type(saved) == "table" and type(saved.refresh) == "string" then
		local response, data = send({
			Url = "https://securetoken.googleapis.com/v1/token?key=" .. API_KEY,
			Method = "POST",
			Headers = { ["Content-Type"] = "application/x-www-form-urlencoded" },
			Body = "grant_type=refresh_token&refresh_token=" .. HttpService:UrlEncode(saved.refresh),
		})
		if not response then
			return false, "offline"
		end
		if response.Success and type(data) == "table" and data.id_token then
			keep(data.user_id, data.id_token, data.refresh_token, data.expires_in)
			return true
		end
		if response.StatusCode ~= 400 then
			return false, "offline"
		end
		-- The old sign-in no longer exists: make a new one.
	end
	local response, data = send({
		Url = "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" .. API_KEY,
		Method = "POST",
		Headers = { ["Content-Type"] = "application/json" },
		Body = HttpService:JSONEncode({ returnSecureToken = true }),
	})
	if response and response.Success and type(data) == "table" and data.idToken then
		keep(data.localId, data.idToken, data.refreshToken, data.expiresIn)
		return true
	end
	return false, "offline"
end

function net.uid()
	return account and account.uid
end

local function address(path, query)
	local parts = {}
	for part in string.gmatch(path, "[^/]+") do
		table.insert(parts, HttpService:UrlEncode(part))
	end
	return DATABASE .. "/" .. table.concat(parts, "/") .. ".json?auth=" .. account.token .. (query or "")
end

-- Returns true, data  or  false, "offline" | "denied".
function net.request(method, path, body, query)
	local signedIn, problem = net.signIn()
	if not signedIn then
		return false, problem
	end
	for attempt = 1, 2 do
		local options = { Url = address(path, query), Method = method }
		if body ~= nil then
			options.Headers = { ["Content-Type"] = "application/json" }
			options.Body = encode(body)
		end
		local response, data = send(options)
		if not response then
			return false, "offline"
		end
		if response.Success then
			-- A sign-in page on a school network also "succeeds": do not read it as an answer.
			if data == nil and response.Body ~= "null" then
				return false, "offline"
			end
			return true, data
		end
		if response.StatusCode ~= 401 and response.StatusCode ~= 403 then
			return false, "offline"
		end
		-- An old sign-in looks the same as "not allowed": renew it once, then believe it.
		if attempt == 1 and not net.signIn(true) then
			return false, "offline"
		end
	end
	return false, "denied"
end

-- A live connection used only as a nudge: the panel then reads what it needs.
function net.stream(path, onMessage)
	local stream = { alive = false }
	local connections = {}
	local client = nil
	local ok = pcall(function()
		client = HttpService:CreateWebStreamClient(Enum.WebStreamClientType.SSE, {
			Url = address(path),
			Method = "GET",
			Headers = { ["Accept"] = "text/event-stream" },
		})
		table.insert(connections, client.Opened:Connect(function()
			stream.alive = true
		end))
		table.insert(connections, client.MessageReceived:Connect(function(message)
			stream.alive = true
			if string.find(message, "auth_revoked", 1, true) then
				stream.alive = false
				stream.dead = true
			elseif not string.find(message, "keep-alive", 1, true) then
				onMessage(message)
			end
		end))
		table.insert(connections, client.Error:Connect(function()
			stream.alive = false
			stream.dead = true
		end))
		table.insert(connections, client.Closed:Connect(function()
			stream.alive = false
			stream.dead = true
		end))
	end)
	if not ok then
		stream.dead = true
	end
	-- Studio allows only a few open streams, so every one gets closed.
	function stream.close()
		stream.alive = false
		for _, connection in ipairs(connections) do
			connection:Disconnect()
		end
		connections = {}
		if client then
			pcall(function()
				client:Close()
			end)
			client = nil
		end
	end
	return stream
end

----------------------------------------------------------------------------------------------
-- studio: build the lesson's folder, and nothing else
----------------------------------------------------------------------------------------------

local studio = {}
local MARK = "LaunchPadStart" -- on folders the panel made, so Rebuild only removes those

function studio.built(name)
	return name ~= nil and workspace:FindFirstChild(name) ~= nil
end

local function toValue(kind, v)
	if kind == "Vector3" then
		return Vector3.new(v[1], v[2], v[3])
	elseif kind == "Vector2" then
		return Vector2.new(v[1], v[2])
	elseif kind == "Color3" then
		return Color3.fromRGB(math.clamp(v[1], 0, 255), math.clamp(v[2], 0, 255), math.clamp(v[3], 0, 255))
	elseif kind == "UDim2" then
		return UDim2.new(v[1], v[2], v[3], v[4])
	elseif kind == "CFrame" then
		return CFrame.new(v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], v[12])
	end
	local enumName = string.match(kind, "^Enum:(%a+)$")
	if enumName then
		return Enum[enumName][v]
	end
	return v
end

local function make(plan, parent)
	for _, node in ipairs(plan) do
		local item = Instance.new(node.class)
		item.Name = node.name
		for _, prop in ipairs(node.props) do
			-- A value Studio does not take is skipped; the rest of the start still builds.
			pcall(function()
				item[prop.name] = toValue(prop.kind, prop.value)
			end)
		end
		if node.source then
			item.Source = node.source
		end
		make(node.children, item)
		item.Parent = parent
	end
end

local function hasSpawn(plan)
	for _, node in ipairs(plan) do
		if node.class == "SpawnLocation" or hasSpawn(node.children) then
			return true
		end
	end
	return false
end

-- One press of Undo takes it all away. Returns true, or false and a message.
function studio.build(lesson, rebuild)
	local name = core.folderName(lesson)
	if not name then
		return false, "There is nothing to build today."
	end
	local old = workspace:FindFirstChild(name)
	if old and not rebuild then
		return true
	end
	if old and not old:GetAttribute(MARK) then
		return false, "You have your own '" .. name .. "' in Workspace. Rename it first."
	end
	local folder = Instance.new("Folder")
	folder.Name = name
	folder:SetAttribute(MARK, true)
	local plan
	local ok = pcall(function()
		plan = core.plan(lesson.studio.starter)
		make(plan, folder)
	end)
	if not ok then
		folder:Destroy()
		return false, "That didn't work. If Studio asks, allow LaunchPad to add scripts."
	end
	local history = game:GetService("ChangeHistoryService")
	local recording = history:TryBeginRecording("LaunchPad start", "Build the start")
	if not recording then
		folder:Destroy()
		return false, "Studio is busy. Try again in a moment."
	end
	local placed = pcall(function()
		if old then
			old.Parent = nil -- not Destroy, so Undo can bring it back
		end
		-- The Baseplate's own spawn pad would sit on top of the start's. Undo brings it back too.
		if hasSpawn(plan) then
			for _, child in ipairs(workspace:GetChildren()) do
				if child.ClassName == "SpawnLocation" and child.Name == "SpawnLocation" then
					child.Parent = nil
				end
			end
		end
		folder.Parent = workspace
	end)
	history:FinishRecording(
		recording,
		placed and Enum.FinishRecordingOperation.Commit or Enum.FinishRecordingOperation.Cancel
	)
	if not placed then
		return false, "That didn't work. Try again."
	end
	return true
end

----------------------------------------------------------------------------------------------
-- ui: draws a plain description of the screen
----------------------------------------------------------------------------------------------

local ui = {}

-- The website's colours and fonts (src/index.css). RobotoMono stands in for JetBrains Mono, which
-- Roblox does not have. A Roblox TextSize is a line's height: about 5/4 of the website's px.
local PURPLE = Color3.fromRGB(98, 34, 204)
local DEEP = Color3.fromRGB(78, 26, 163)
local ORANGE = Color3.fromRGB(180, 83, 9)
local GREEN = Color3.fromRGB(22, 101, 52)
local INK = Color3.fromRGB(58, 59, 60)
local STRONG = Color3.fromRGB(55, 65, 81)
local GREY = Color3.fromRGB(107, 114, 128)
local WHITE = Color3.fromRGB(255, 255, 255)
local PAGE = Color3.fromRGB(246, 245, 248)
local EDGE = Color3.fromRGB(230, 224, 240)
local EDGE_STRONG = Color3.fromRGB(205, 189, 236)
local CREAM = Color3.fromRGB(255, 244, 214)
local CODE_BACK = Color3.fromRGB(250, 250, 250)
local CODE_EDGE = Color3.fromRGB(229, 231, 235)
local RED = Color3.fromRGB(220, 38, 38)
local BROWN = Color3.fromRGB(146, 64, 14)

local function family(name, weight)
	return Font.new("rbxasset://fonts/families/" .. name .. ".json", weight)
end
local BODY = family("Quicksand", Enum.FontWeight.Medium)
local BOLD = family("Quicksand", Enum.FontWeight.Bold)
local TITLE = family("Montserrat", Enum.FontWeight.Bold)
local CODE = family("RobotoMono", Enum.FontWeight.Regular)

local WORDS = 19 -- the size of ordinary words
local SPACED = 1.2 -- and the room between their lines

local COLOURS = { purple = PURPLE, deep = DEEP, grey = GREY, green = GREEN, white = WHITE, strong = STRONG }

-- The website's own colours (quizStyles.js, CheckFeedbackBanner.jsx): back, strong, words.
local OPTION = {
	{ Color3.fromRGB(219, 234, 254), Color3.fromRGB(37, 99, 235), Color3.fromRGB(30, 58, 138) },
	{ Color3.fromRGB(237, 233, 254), Color3.fromRGB(124, 58, 237), Color3.fromRGB(76, 29, 149) },
	{ Color3.fromRGB(207, 250, 254), Color3.fromRGB(8, 145, 178), Color3.fromRGB(22, 78, 99) },
	{ Color3.fromRGB(252, 231, 243), Color3.fromRGB(219, 39, 119), Color3.fromRGB(131, 24, 67) },
}
-- back, edge, words
local PASS = { Color3.fromRGB(220, 252, 231), Color3.fromRGB(187, 247, 208), Color3.fromRGB(22, 101, 52) }
local FAIL = { Color3.fromRGB(255, 251, 235), Color3.fromRGB(253, 230, 138), BROWN }
local TUTOR = { Color3.fromRGB(239, 246, 255), Color3.fromRGB(191, 219, 254), Color3.fromRGB(30, 58, 138) }
local NOTE = { CREAM, Color3.fromRGB(253, 230, 138), BROWN }

local HEADER, BANNER = 44, 26

local function new(class, props, parent)
	local item = Instance.new(class)
	for key, value in pairs(props) do
		item[key] = value
	end
	item.Parent = parent
	return item
end

local function corner(item, radius)
	new("UICorner", { CornerRadius = UDim.new(0, radius or 8) }, item)
end

local function outline(item, colour, thickness)
	new("UIStroke", {
		Color = colour,
		Thickness = thickness or 1.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	}, item)
end

local function pad(item, x, y)
	new("UIPadding", {
		PaddingLeft = UDim.new(0, x),
		PaddingRight = UDim.new(0, x),
		PaddingTop = UDim.new(0, y),
		PaddingBottom = UDim.new(0, y),
	}, item)
end

local function column(item, gap)
	new("UIListLayout", { Padding = UDim.new(0, gap), SortOrder = Enum.SortOrder.LayoutOrder }, item)
end

local function label(parent, text, props)
	local base = {
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Size = UDim2.new(1, 0, 0, 0),
		AutomaticSize = Enum.AutomaticSize.Y,
		FontFace = BODY,
		TextSize = WORDS,
		LineHeight = SPACED,
		TextColor3 = INK,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		Text = text,
	}
	for key, value in pairs(props or {}) do
		base[key] = value
	end
	return new("TextLabel", base, parent)
end

local function box(parent, height, props)
	local base = {
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Size = UDim2.new(1, 0, 0, height),
	}
	for key, value in pairs(props or {}) do
		base[key] = value
	end
	return new("Frame", base, parent)
end

-- As tall as what is put in it.
local function stack(parent, gap, props)
	local frame = box(parent, 0, props)
	frame.AutomaticSize = Enum.AutomaticSize.Y
	column(frame, gap)
	return frame
end

local function button(parent, item, act)
	local styles = {
		primary = { ORANGE, WHITE, item.tall and 72 or 52, item.tall and 26 or 21 },
		secondary = { WHITE, PURPLE, 38, 18 },
	}
	local style = styles[item.style or "secondary"]
	local b = new("TextButton", {
		BackgroundColor3 = style[1],
		BorderSizePixel = 0,
		Size = UDim2.new(1, 0, 0, style[3]),
		FontFace = BOLD,
		TextSize = style[4],
		TextColor3 = style[2],
		Text = item.text,
	}, parent)
	corner(b)
	if item.style ~= "primary" then
		outline(b, PURPLE)
	end
	b.Activated:Connect(function()
		act(item.action, item.arg)
	end)
	return b, style[3]
end

local DRAW = {}

-- A holder per item keeps them in order.
local function drawItems(parent, items, act, io)
	for index, item in ipairs(items) do
		local holder = box(parent, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = index })
		DRAW[item.kind](holder, item, act, io)
	end
end

function DRAW.text(parent, item)
	label(parent, item.text, {
		TextSize = item.size or WORDS,
		FontFace = item.title and TITLE or item.bold and BOLD or BODY,
		LineHeight = item.title and 1.1 or SPACED,
		TextColor3 = COLOURS[item.colour] or INK,
		TextXAlignment = item.centre and Enum.TextXAlignment.Center or Enum.TextXAlignment.Left,
	})
end

function DRAW.gap(parent, item)
	box(parent, item.height)
end

local function codeBox(parent, text, order)
	local code = label(parent, core.paint(text), {
		BackgroundTransparency = 0,
		BackgroundColor3 = CODE_BACK,
		FontFace = CODE,
		TextSize = 17,
		RichText = true,
		LayoutOrder = order,
	})
	corner(code)
	outline(code, CODE_EDGE)
	pad(code, 12, 10)
end

-- The lesson's own words: headings, paragraphs, hanging bullets and numbers, and code boxes.
-- `white` is for the purple cards: centred, with every colour left out.
function DRAW.blocks(parent, item)
	local white = item.white
	column(parent, 9)
	local order = 0
	local function words(holder, rich, bold, props)
		local base = {
			RichText = true,
			TextColor3 = white and WHITE or bold and DEEP or INK,
			FontFace = (white or bold) and TITLE or BODY,
			TextSize = bold and (white and 23 or 21) or WORDS,
			LineHeight = bold and 1.1 or SPACED,
			TextXAlignment = white and Enum.TextXAlignment.Center or Enum.TextXAlignment.Left,
			LayoutOrder = order,
		}
		for key, value in pairs(props or {}) do
			base[key] = value
		end
		label(holder, core.rich(rich, white), base)
	end
	for _, block in ipairs(item.blocks) do
		if block.code then
			order = order + 1
			codeBox(parent, tostring(block.code), order)
		else
			for _, part in ipairs(core.lines(block)) do
				order = order + 1
				if part.mark and not white then
					local row = box(parent, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = order })
					local room = part.mark == "•" and 16 or 26
					label(row, part.mark, { Size = UDim2.fromOffset(room, 23), AutomaticSize = Enum.AutomaticSize.None })
					words(row, part.rich, false, {
						Position = UDim2.fromOffset(room, 0),
						Size = UDim2.new(1, -room, 0, 0),
					})
				else
					words(parent, (part.mark and part.mark .. " " or "") .. part.rich, block.bold == true)
				end
			end
		end
	end
end

-- The website's card: a purple title bar over white, or white alone. The white starts with square
-- corners, so it sits flat under the bar.
function DRAW.card(parent, item, act, io)
	local titled = item.title ~= nil and item.title ~= ""
	local card = stack(parent, 0, { BackgroundTransparency = 0, BackgroundColor3 = titled and PURPLE or WHITE })
	corner(card)
	outline(card, titled and #item.items == 0 and PURPLE or EDGE)
	if titled then
		local bar = label(card, item.title, { FontFace = TITLE, LineHeight = 1.1, TextColor3 = WHITE, LayoutOrder = 1 })
		pad(bar, 12, 10)
	end
	if #item.items == 0 then
		return
	end
	local white = box(card, 0, {
		AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundTransparency = 0,
		BackgroundColor3 = WHITE,
		LayoutOrder = 2,
	})
	corner(white)
	if titled then
		box(white, 8, { BackgroundTransparency = 0, BackgroundColor3 = WHITE })
	end
	local inside = stack(white, 10)
	pad(inside, 12, 12)
	drawItems(inside, item.items, act, io)
end

-- A recap's purple side.
function DRAW.hero(parent, item, act, io)
	local card = stack(parent, 6, { BackgroundTransparency = 0, BackgroundColor3 = PURPLE })
	corner(card)
	pad(card, 12, 18)
	drawItems(card, item.items, act, io)
end

-- The lesson's introduction (InformationTask.jsx): its title, what kind it is, what it is about.
function DRAW.intro(parent, item)
	local card = stack(parent, 14, { BackgroundTransparency = 0, BackgroundColor3 = PURPLE })
	corner(card)
	pad(card, 18, 26)
	label(card, item.heading, {
		FontFace = TITLE,
		TextSize = 36,
		LineHeight = 1,
		TextColor3 = WHITE,
		LayoutOrder = 1,
	})
	if #item.meta > 0 then
		local pills = box(card, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = 2 })
		local layout = new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal,
			Padding = UDim.new(0, 8),
			SortOrder = Enum.SortOrder.LayoutOrder,
		}, pills)
		pcall(function()
			layout.Wraps = true
		end)
		for index, words in ipairs(item.meta) do
			local pill = label(pills, words, {
				Size = UDim2.new(),
				AutomaticSize = Enum.AutomaticSize.XY,
				FontFace = BOLD,
				TextSize = 16,
				LineHeight = 1,
				TextColor3 = WHITE,
				TextWrapped = false,
				LayoutOrder = index,
			})
			corner(pill, 14)
			outline(pill, Color3.fromRGB(164, 128, 226), 1)
			pad(pill, 11, 5)
		end
	end
	if item.description then
		label(card, item.description, {
			TextSize = 21,
			TextColor3 = Color3.fromRGB(239, 233, 250),
			LayoutOrder = 3,
		})
	end
end

-- The child's own coding moments, two in a row (BadgeStickerSheet.jsx).
function DRAW.stickers(parent, item)
	column(parent, 10)
	for first = 1, #item.moments, 2 do
		local row = box(parent, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = first })
		local layout = new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal,
			Padding = UDim.new(0, 10),
			SortOrder = Enum.SortOrder.LayoutOrder,
		}, row)
		pcall(function()
			layout.ItemLineAlignment = Enum.ItemLineAlignment.Stretch
		end)
		for index = first, math.min(first + 1, #item.moments) do
			local badge = item.moments[index]
			local sticker = stack(row, 2, {
				Size = UDim2.new(0.5, -5, 0, 0),
				BackgroundTransparency = 0,
				BackgroundColor3 = WHITE,
				LayoutOrder = index,
			})
			corner(sticker, 14)
			outline(sticker, EDGE)
			pad(sticker, 8, 10)
			local centre = Enum.TextXAlignment.Center
			label(sticker, badge.emoji, { TextSize = 38, LineHeight = 1, TextXAlignment = centre, LayoutOrder = 1 })
			label(sticker, badge.title, {
				FontFace = TITLE,
				TextSize = 17,
				LineHeight = 1,
				TextColor3 = STRONG,
				TextXAlignment = centre,
				LayoutOrder = 2,
			})
			if badge.blurb ~= "" then
				label(sticker, badge.blurb, { TextSize = 16, LineHeight = 1.1, TextXAlignment = centre, LayoutOrder = 3 })
			end
		end
	end
end

-- The class wall: a card per badge with the names of everyone who earned it. No counts.
function DRAW.wall(parent, item)
	column(parent, 8)
	for index, row in ipairs(item.rows) do
		local card = box(parent, 0, {
			AutomaticSize = Enum.AutomaticSize.Y,
			BackgroundTransparency = 0,
			BackgroundColor3 = WHITE,
			LayoutOrder = index,
		})
		corner(card)
		outline(card, EDGE)
		pad(card, 12, 9)
		label(card, row.emoji, {
			Size = UDim2.fromOffset(30, 30),
			AutomaticSize = Enum.AutomaticSize.None,
			TextSize = 28,
			LineHeight = 1,
		})
		local words = stack(card, 1, { Position = UDim2.fromOffset(40, 2), Size = UDim2.new(1, -40, 0, 0) })
		label(words, row.title, { FontFace = BOLD, TextColor3 = STRONG, LayoutOrder = 1 })
		label(words, table.concat(row.names, ", "), { LayoutOrder = 2 })
	end
end

-- A coloured box that grows with what is put in it.
local function notice(parent, colours)
	local card = stack(parent, 6, { BackgroundTransparency = 0, BackgroundColor3 = colours[1] })
	corner(card)
	outline(card, colours[2])
	pad(card, 12, 10)
	return card
end

-- Something the panel has to say: "That code isn't today's."
function DRAW.message(parent, item)
	label(notice(parent, NOTE), item.text, { FontFace = BOLD, TextColor3 = BROWN })
end

-- A round symbol with words beside it.
local function symbolRow(parent, symbol, words, colour, size, order)
	local row = box(parent, 24, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = order })
	local circle = new("TextLabel", {
		Size = UDim2.fromOffset(22, 22),
		BackgroundColor3 = colour,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = 15,
		TextColor3 = WHITE,
		Text = symbol,
	}, row)
	corner(circle, 11)
	label(row, words, {
		Position = UDim2.fromOffset(32, 0),
		Size = UDim2.new(1, -32, 0, 0),
		FontFace = BOLD,
		TextSize = size,
		TextColor3 = colour,
	})
end

function DRAW.mark(parent, item)
	local colours = item.right and PASS or FAIL
	local words = item.right and "Correct!" or "Not quite right, try again."
	symbolRow(notice(parent, colours), item.right and "✓" or "!", words, colours[3], WORDS, 1)
end

function DRAW.tutorHint(parent, item, act)
	local card = notice(parent, TUTOR)
	symbolRow(card, "💡", "Hint from your tutor", TUTOR[3], 17, 1)
	label(card, item.text, { TextSize = 20, TextColor3 = TUTOR[3], LayoutOrder = 2 })
	local got = new("TextButton", {
		Size = UDim2.fromOffset(76, 32),
		BackgroundColor3 = WHITE,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = 17,
		TextColor3 = TUTOR[3],
		Text = "Got it",
		LayoutOrder = 3,
	}, card)
	corner(got)
	outline(got, TUTOR[3])
	got.Activated:Connect(function()
		act("gotIt")
	end)
end

-- "Stuck? See a hint": the lesson's own hints, shut until pressed.
function DRAW.stuck(parent, item, act)
	column(parent, 6)
	box(parent, 1, { BackgroundTransparency = 0, BackgroundColor3 = EDGE, LayoutOrder = 1 })
	local open = new("TextButton", {
		Size = UDim2.new(1, 0, 0, 32),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = 18,
		TextColor3 = PURPLE,
		TextXAlignment = Enum.TextXAlignment.Left,
		Text = (item.open and "▾" or "▸") .. "  Stuck? See a hint",
		LayoutOrder = 2,
	}, parent)
	open.Activated:Connect(function()
		act("hints")
	end)
	if item.open then
		local hints = box(parent, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = 3 })
		DRAW.blocks(hints, { blocks = { { text = "• " .. table.concat(item.hints, "\n• ") } } })
	end
end

-- An address to copy: it can be selected, not changed.
function DRAW.address(parent, item)
	local field = new("TextBox", {
		Size = UDim2.new(1, 0, 0, 0),
		AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundColor3 = Color3.fromRGB(255, 247, 237),
		BorderSizePixel = 0,
		FontFace = CODE,
		TextSize = 17,
		TextColor3 = INK,
		TextWrapped = true,
		TextEditable = false,
		ClearTextOnFocus = false,
		Text = item.text,
	}, parent)
	corner(field)
	outline(field, ORANGE)
	pad(field, 10, 14)
end

function DRAW.step(parent, item, act)
	local row = box(parent, 26, { AutomaticSize = Enum.AutomaticSize.Y })
	local tick = new("TextButton", {
		Size = UDim2.fromOffset(26, 26),
		BackgroundColor3 = item.ticked and GREEN or WHITE,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = 22,
		TextColor3 = WHITE,
		Text = item.ticked and "✓" or "",
	}, row)
	corner(tick, 6)
	outline(tick, item.ticked and GREEN or GREY)
	local words = stack(row, 6, { Position = UDim2.fromOffset(36, 1), Size = UDim2.new(1, -36, 0, 0) })
	label(words, item.text, { TextColor3 = item.ticked and GREY or INK, LayoutOrder = 1 })
	if item.code then
		codeBox(words, item.code, 2)
	end
	tick.Activated:Connect(function()
		act("tick", item.index)
	end)
end

-- The website's answer card: coloured by its place, filled when it is the child's answer.
function DRAW.option(parent, item, act)
	local colour = OPTION[(item.index - 1) % #OPTION + 1]
	local b = new("TextButton", {
		Size = UDim2.new(1, 0, 0, 42),
		AutomaticSize = Enum.AutomaticSize.Y,
		AutoButtonColor = not item.locked,
		BackgroundColor3 = item.selected and colour[2] or colour[1],
		BorderSizePixel = 0,
		Text = "",
	}, parent)
	corner(b)
	outline(b, colour[2])
	local letter = new("TextLabel", {
		Position = UDim2.fromOffset(9, 9),
		Size = UDim2.fromOffset(24, 24),
		BackgroundColor3 = item.selected and WHITE or colour[2],
		BackgroundTransparency = item.selected and 0.78 or 0,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = 17,
		TextColor3 = WHITE,
		Text = string.upper(tostring(item.id)),
	}, b)
	corner(letter, 5)
	local words = label(b, item.text, {
		Position = UDim2.fromOffset(43, 0),
		Size = UDim2.new(1, -53, 0, 42),
		FontFace = CODE,
		TextSize = 17,
		TextColor3 = item.selected and WHITE or colour[3],
		TextYAlignment = Enum.TextYAlignment.Center,
	})
	pad(words, 0, 10)
	if not item.locked then
		b.Activated:Connect(function()
			act("choose", item.id)
		end)
	end
end

-- The website's short answer: the box, then "Submit Answer" while there is something new to send.
function DRAW.answer(parent, item, act, io)
	column(parent, 10)
	local field = new("TextBox", {
		Size = UDim2.new(1, 0, 0, item.locked and 44 or 90),
		AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundColor3 = item.locked and PAGE or WHITE,
		BorderSizePixel = 0,
		FontFace = BODY,
		TextSize = WORDS,
		TextColor3 = INK,
		PlaceholderColor3 = GREY,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Top,
		MultiLine = true,
		ClearTextOnFocus = false,
		TextEditable = not item.locked,
		PlaceholderText = "Type your answer here…",
		Text = item.locked and item.sent or io.inputs.answer or "",
		LayoutOrder = 1,
	}, parent)
	corner(field)
	pad(field, 12, 11)
	outline(field, item.locked and EDGE or EDGE_STRONG)
	if item.locked then
		return
	end
	local submit = new("TextButton", {
		Size = UDim2.fromOffset(150, 42),
		BackgroundColor3 = ORANGE,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = WORDS,
		TextColor3 = WHITE,
		Text = "Submit Answer",
		LayoutOrder = 2,
	}, parent)
	corner(submit)
	local function refresh()
		local words = core.trim(field.Text)
		submit.Visible = words ~= item.sent
		submit.BackgroundTransparency = words == "" and 0.5 or 0
	end
	refresh()
	field:GetPropertyChangedSignal("Text"):Connect(function()
		io.inputs.answer = field.Text
		refresh()
		io.typed()
	end)
	io.fields.answer = field
	submit.Activated:Connect(function()
		act("submit")
	end)
end

-- "Got it!" goes once the answer has been marked wrong, as on the website.
function DRAW.sent(parent, item)
	local words = (item.wrong and "" or "✅ <b>Got it!</b> ") .. "Your answer: <b>" .. core.escape(item.text) .. "</b>"
	local strip = label(parent, words, {
		BackgroundTransparency = 0,
		BackgroundColor3 = PASS[1],
		TextColor3 = PASS[3],
		RichText = true,
	})
	corner(strip)
	outline(strip, Color3.fromRGB(22, 163, 74))
	pad(strip, 12, 9)
end

function DRAW.input(parent, item, _, io)
	local field = new("TextBox", {
		Size = UDim2.new(1, 0, 0, item.big and 52 or 42),
		BackgroundColor3 = WHITE,
		BorderSizePixel = 0,
		FontFace = item.big and CODE or BODY,
		TextSize = item.big and 28 or 20,
		TextColor3 = INK,
		PlaceholderColor3 = GREY,
		ClearTextOnFocus = false,
		PlaceholderText = item.placeholder or "",
		Text = io.inputs[item.key] or "",
	}, parent)
	corner(field)
	outline(field, EDGE_STRONG)
	field:GetPropertyChangedSignal("Text"):Connect(function()
		if item.big then
			local upper = string.upper(field.Text)
			if upper ~= field.Text then
				field.Text = upper
				return
			end
		end
		io.inputs[item.key] = field.Text
	end)
	io.fields[item.key] = field
end

function DRAW.button(parent, item, act)
	button(parent, item, act)
end

function DRAW.symbol(parent, item)
	local holder = box(parent, 70)
	local circle = new("TextLabel", {
		Size = UDim2.fromOffset(70, 70),
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.fromScale(0.5, 0),
		BackgroundColor3 = item.dark and DEEP or GREEN,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = item.dark and 44 or 48,
		TextColor3 = WHITE,
		Text = item.symbol,
	}, holder)
	corner(circle, 35)
	if item.dark then
		outline(circle, WHITE)
	end
end

local TextService = game:GetService("TextService")
local TweenService = game:GetService("TweenService")

-- The top bar: LaunchPad, the website's Help button, the name (what fits of it) and •••.
local function drawHeader(root, view, act)
	local header = box(root, HEADER, { BackgroundTransparency = 0, BackgroundColor3 = PURPLE })
	label(header, "LaunchPad", {
		Position = UDim2.fromOffset(12, 0),
		Size = UDim2.new(0, 92, 1, 0),
		AutomaticSize = Enum.AutomaticSize.None,
		FontFace = TITLE,
		TextWrapped = false,
		TextColor3 = WHITE,
	})
	local right = 8
	if view.menu then
		local more = new("TextButton", {
			AnchorPoint = Vector2.new(1, 0.5),
			Position = UDim2.new(1, -right, 0.5, 0),
			Size = UDim2.fromOffset(38, 28),
			BackgroundColor3 = DEEP,
			BorderSizePixel = 0,
			FontFace = BOLD,
			TextSize = 22,
			TextColor3 = WHITE,
			Text = "•••",
		}, header)
		corner(more, 6)
		more.Activated:Connect(function()
			act("menu")
		end)
		right = right + 38 + 6
	end
	if not view.name then
		return
	end
	local name = label(header, view.name, {
		AnchorPoint = Vector2.new(1, 0),
		AutomaticSize = Enum.AutomaticSize.None,
		FontFace = BOLD,
		TextSize = 17,
		TextColor3 = WHITE,
		TextTruncate = Enum.TextTruncate.AtEnd,
		TextWrapped = false,
	})
	local asked = view.help == "asked"
	local helpWidth = asked and 120 or 66
	local help = new("TextButton", {
		AnchorPoint = Vector2.new(1, 0.5),
		Size = UDim2.fromOffset(helpWidth, 28),
		AutoButtonColor = not asked,
		BackgroundColor3 = asked and RED or PURPLE,
		BorderSizePixel = 0,
		FontFace = BOLD,
		TextSize = asked and 14 or 16,
		TextColor3 = WHITE,
		Text = asked and "✋ Help requested" or "✋ Help",
	}, header)
	corner(help, 6)
	outline(help, asked and RED or Color3.fromRGB(190, 160, 240))
	if not asked then
		help.Activated:Connect(function()
			act("help")
		end)
	end
	-- Measured in a slightly wider font: this must not wait for Quicksand to load.
	local wanted = TextService:GetTextSize(view.name, 17, Enum.Font.GothamBold, Vector2.new(1000, 30)).X + 4
	local function fit()
		local room = header.AbsoluteSize.X - 104 - helpWidth - 8 - 6 - right
		-- No room for even the start of it: the button takes its place.
		local width = room < 24 and 0 or math.min(wanted, room)
		name.Visible = width > 0
		name.Position = UDim2.new(1, -right, 0, 0)
		name.Size = UDim2.new(0, width, 1, 0)
		help.Position = UDim2.new(1, -(right + (width > 0 and width + 6 or 0)), 0.5, 0)
	end
	fit()
	header:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
end

-- "Coding moment": the child's new badge, over the top of the screen for a few seconds
-- (BadgeCelebration.jsx). It only slides in the first time it is drawn.
local function drawAward(root, badge, fresh)
	local at = UDim2.new(0, 10, 0, HEADER + 8)
	local layer = box(root, 0, {
		AutomaticSize = Enum.AutomaticSize.Y,
		Position = fresh and UDim2.new(0, 10, 0, HEADER - 24) or at,
		Size = UDim2.new(1, -20, 0, 0),
		BackgroundTransparency = 0,
		BackgroundColor3 = WHITE,
		ZIndex = 10,
	})
	corner(layer, 14)
	outline(layer, EDGE_STRONG, 2)
	pad(layer, 14, 10)
	label(layer, badge.emoji, {
		Size = UDim2.fromOffset(46, 50),
		AutomaticSize = Enum.AutomaticSize.None,
		TextSize = 42,
		LineHeight = 1,
	})
	local words = stack(layer, 2, { Position = UDim2.fromOffset(56, 0), Size = UDim2.new(1, -56, 0, 0) })
	label(words, "CODING MOMENT", {
		FontFace = BOLD,
		TextSize = 13,
		LineHeight = 1,
		TextColor3 = PURPLE,
		LayoutOrder = 1,
	})
	label(words, badge.title, { FontFace = TITLE, LineHeight = 1, TextColor3 = STRONG, LayoutOrder = 2 })
	if badge.blurb ~= "" then
		label(words, badge.blurb, { TextSize = 16, LineHeight = 1.1, LayoutOrder = 3 })
	end
	if fresh then
		TweenService:Create(layer, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Position = at }):Play()
	end
end

-- `typed` is told when the child changes the short answer.
function ui.create(widget, act, typed)
	local inputs = {}
	local io = { inputs = inputs, fields = {}, typed = typed }
	pcall(function()
		widget.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	end)
	local root = box(widget, 0, { BackgroundTransparency = 0, BackgroundColor3 = PAGE })
	root.Size = UDim2.fromScale(1, 1)
	local last, lastScreen, lastTask, lastAward, scroll = nil, nil, nil, nil, nil

	local function draw(view)
		local signature = HttpService:JSONEncode(view)
		if signature == last then
			return
		end
		last = signature
		local same = view.screen == lastScreen and view.task == lastTask
		local position = scroll and same and scroll.CanvasPosition
		-- A hint arriving must not stop the child typing: note where they are in which box.
		local typing, cursor = nil, nil
		for key, field in pairs(io.fields) do
			if same and field:IsFocused() then
				typing, cursor = key, field.CursorPosition
			end
		end
		io.fields = {}
		lastScreen, lastTask = view.screen, view.task
		root:ClearAllChildren()
		root.BackgroundColor3 = view.dark and DEEP or PAGE
		drawHeader(root, view, act)

		local top = HEADER
		if view.banner then
			local banner = label(root, view.banner, {
				Position = UDim2.fromOffset(0, top),
				Size = UDim2.new(1, 0, 0, BANNER),
				AutomaticSize = Enum.AutomaticSize.None,
				BackgroundTransparency = 0,
				BackgroundColor3 = CREAM,
				TextSize = 16,
				TextXAlignment = Enum.TextXAlignment.Center,
			})
			banner.ZIndex = 2
			top = top + BANNER
		end

		local footerHeight = 0
		if view.footer then
			local footer = box(root, 0, { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1) })
			pad(footer, 10, 8)
			column(footer, 8)
			footerHeight = 8
			for index, item in ipairs(view.footer) do
				if item.kind == "button" then
					local b, height = button(footer, item, act)
					b.LayoutOrder = index
					footerHeight = footerHeight + height + 8
				else
					label(footer, item.text, {
						LayoutOrder = index,
						Size = UDim2.new(1, 0, 0, 18),
						AutomaticSize = Enum.AutomaticSize.None,
						TextSize = 15,
						TextColor3 = GREY,
						TextXAlignment = Enum.TextXAlignment.Center,
					})
					footerHeight = footerHeight + 26
				end
			end
			footerHeight = footerHeight + 8
			footer.Size = UDim2.new(1, 0, 0, footerHeight)
		end

		scroll = new("ScrollingFrame", {
			Position = UDim2.fromOffset(0, top),
			Size = UDim2.new(1, 0, 1, -(top + footerHeight)),
			BackgroundTransparency = 1,
			BorderSizePixel = 0,
			ScrollBarThickness = 8,
			ScrollBarImageColor3 = EDGE_STRONG,
			CanvasSize = UDim2.new(),
			AutomaticCanvasSize = Enum.AutomaticSize.Y,
			ScrollingDirection = Enum.ScrollingDirection.Y,
		}, root)
		pad(scroll, 10, 10)
		column(scroll, 10)
		drawItems(scroll, view.body, act, io)
		if view.award then
			drawAward(root, view.award, view.award.key ~= lastAward)
			lastAward = view.award.key
		end
		if position then
			scroll.CanvasPosition = position
		end
		if typing and io.fields[typing] then
			io.fields[typing]:CaptureFocus()
			io.fields[typing].CursorPosition = cursor
		end
	end

	return { draw = draw, inputs = inputs }
end

----------------------------------------------------------------------------------------------
-- main: what the child sees, and what happens when they press something
----------------------------------------------------------------------------------------------

local NAME_SETTING = "LaunchPadName"
local CODE_SETTING = "LaunchPadCode"
local HINT_SETTING = "LaunchPadHintGone" -- the "at" of the hint they pressed Got it on
local NOT_SENT = "That didn't send. Try again."

local toolbar = plugin:CreateToolbar("LaunchPad")
local toolbarButton = toolbar:CreateButton("LaunchPad", "Open your LaunchPad lesson", "", "LaunchPad")
toolbarButton.ClickableWhenViewportHidden = true

local info = DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Left, false, false, 320, 600, 280, 360)
local made, widget = pcall(function()
	return plugin:CreateDockWidgetPluginGuiAsync("LaunchPadPanel", info)
end)
if not made then
	widget = plugin:CreateDockWidgetPluginGui("LaunchPadPanel", info)
end
widget.Title = "LaunchPad"

local generation = 0 -- goes up on every join and leave; old loops stop
local class = nil -- the class the child is in, or nil
local message = nil -- shown on the join screen
local busy = false
local overlay = nil -- "menu", "name" or "rebuild"
local panel = nil
local act -- set below

local function savedName()
	return core.cleanName(plugin:GetSetting(NAME_SETTING))
end

local function text(words, options)
	local item = { kind = "text", text = words }
	for key, value in pairs(options or {}) do
		item[key] = value
	end
	return item
end

local function pressable(words, action, options)
	local item = { kind = "button", text = words, action = action }
	for key, value in pairs(options or {}) do
		item[key] = value
	end
	return item
end

-- A white card, with a purple title bar when it has a title.
local function card(title, items)
	return { kind = "card", title = title, items = items }
end

local function joinView()
	local body = {
		text("Today's class code", { bold = true }),
		{ kind = "input", key = "code", big = true, placeholder = "ABCD" },
		text("Your first name", { bold = true }),
		{ kind = "input", key = "name" },
		{ kind = "gap", height = 4 },
		pressable(busy and "Joining..." or "Join", "join", { style = "primary" }),
		text("A new code each class.", { size = 17, colour = "grey", centre = true }),
	}
	local view = { screen = "join", body = { card("Join today's class", body) } }
	if message then
		table.insert(view.body, 1, { kind = "message", text = message })
	end
	return view
end

-- This class asks for a newer panel, and the child has not pressed "Carry on for now".
local function needsNewPanel(c)
	return not c.carryOn and core.older(PANEL_VERSION, c.lesson.minPanelVersion)
end

local function screenOf(c)
	return core.screen(c.lesson, c.live, studio.built(core.folderName(c.lesson)))
end

-- The tutor's hint, when it is on this child's screen: not on "Eyes on your tutor", before Start
-- or once they have pressed Got it.
local function hintShowing(c)
	local hint = core.tutorHint(c.node, c.live)
	if not hint or c.hintGone == tostring(hint.at) or c.live.state ~= "active" then
		return nil
	end
	if screenOf(c) == "eyes" or needsNewPanel(c) then
		return nil
	end
	return hint
end

-- An answer that landed just as the class moved on says nothing about the new question.
local function quizState(c)
	local id = tostring(c.live.taskId)
	if c.sending and c.sending.task == id then
		return "sending", c.sending.answer
	end
	if c.answeredTask ~= id then
		return "open", nil
	end
	return core.quizState(c.node)
end

local function count(body, task)
	local words = string.upper(tostring(task.label or ""))
	table.insert(body, text(words, { size = 13, title = true, colour = "purple" }))
end

-- The words above a task's work. A tutor's page from before 1.2 sends only the plain ones.
local function wordsOf(task, plain)
	local blocks = type(task.blocks) == "table" and task.blocks or nil
	if not blocks then
		blocks = {}
		if plain and plain ~= task.title then
			table.insert(blocks, { text = tostring(plain) })
		end
		if task.code then
			table.insert(blocks, { code = tostring(task.code) })
		end
	end
	return #blocks > 0 and { { kind = "blocks", blocks = blocks } } or {}
end

local function studioView(view, task)
	local body = view.body
	local record = core.stepsRecord(class.node.panelSteps, task.id)
	if record and record.doneAt then
		view.screen = "done"
		table.insert(
			body,
			card(nil, {
				{ kind = "gap", height = 4 },
				{ kind = "symbol", symbol = "✓" },
				text("Nice one, " .. class.name .. "!", { size = 25, title = true, colour = "deep", centre = true }),
				text("Show your tutor, or wait here for the next task.", { centre = true }),
			})
		)
		view.footer = { pressable("Not finished yet", "notDone") }
		return
	end
	count(body, task)
	local items = wordsOf(task, task.explainer)
	local steps = type(task.steps) == "table" and task.steps or {}
	local ticks = core.ticks(record, #steps)
	for i, step in ipairs(steps) do
		table.insert(items, {
			kind = "step",
			index = i,
			text = tostring(step.text or ""),
			code = step.code and tostring(step.code) or nil,
			ticked = ticks[i],
		})
	end
	if task.checkIt then
		table.insert(items, text("Check it: " .. tostring(task.checkIt), { bold = true }))
	end
	if type(task.stuck) == "table" and #task.stuck > 0 then
		local hints = {}
		for _, hint in ipairs(task.stuck) do
			table.insert(hints, tostring(hint))
		end
		table.insert(items, { kind = "stuck", open = class.hintsOpen == true, hints = hints })
	end
	table.insert(body, card(tostring(task.title or ""), items))
	view.footer = { pressable("I've done it", "done", { style = "primary", tall = true }) }
end

local function question(body, task)
	count(body, task)
	table.insert(body, card(tostring(task.title or ""), wordsOf(task, task.question)))
end

local function choiceView(view, task)
	local body = view.body
	question(body, task)
	local state, answer = quizState(class)
	for index, option in ipairs(type(task.options) == "table" and task.options or {}) do
		table.insert(body, {
			kind = "option",
			index = index,
			id = option.id,
			text = tostring(option.text or ""),
			selected = answer == tostring(option.id),
			locked = state ~= "open" and state ~= "wrong",
		})
	end
	if state == "sending" or state == "sent" then
		table.insert(body, text("Checking…", { colour = "grey", centre = true }))
	elseif state ~= "open" then
		table.insert(body, { kind = "mark", right = state == "right" })
	end
end

local function answerView(view, task)
	local body = view.body
	question(body, task)
	local state, answer = quizState(class)
	table.insert(body, { kind = "answer", locked = state ~= "open" and state ~= "wrong", sent = answer })
	if state == "sending" then
		table.insert(body, text("Sending…", { colour = "grey", centre = true }))
	elseif state ~= "open" then
		table.insert(body, { kind = "sent", text = answer, wrong = state == "wrong" })
	end
	if state == "right" or state == "wrong" then
		table.insert(body, { kind = "mark", right = state == "right" })
	end
end

-- A recap's first blocks are its purple side; any other slide has its title on the card.
local function slideView(view, task)
	count(view.body, task)
	local blocks = type(task.blocks) == "table" and task.blocks or {}
	local hero = math.min(tonumber(task.hero) or 0, #blocks)
	if hero > 0 then
		local items = {}
		-- The title's own emoji heads it.
		local emoji = string.match(tostring(task.title or ""), "^([\128-\255]+) ")
		if emoji and not string.find(tostring(blocks[1].text), emoji, 1, true) then
			table.insert(items, text(emoji, { size = 34, centre = true }))
		end
		table.insert(items, { kind = "blocks", white = true, blocks = table.move(blocks, 1, hero, 1, {}) })
		table.insert(view.body, { kind = "hero", items = items })
	end
	local rest = table.move(blocks, hero + 1, #blocks, 1, {})
	local items = #rest > 0 and { { kind = "blocks", blocks = rest } } or {}
	if hero == 0 or #items > 0 then
		table.insert(view.body, card(hero == 0 and tostring(task.title or "") or nil, items))
	end
	if task.pictures then
		view.footer = { { kind = "note", text = "Pictures are on the shared screen." } }
	end
end

local function introView(view, task)
	count(view.body, task)
	local meta = {}
	for _, words in ipairs(type(task.meta) == "table" and task.meta or {}) do
		table.insert(meta, tostring(words))
	end
	table.insert(view.body, {
		kind = "intro",
		heading = tostring(task.heading or task.title or ""),
		meta = meta,
		description = str(task.description),
	})
end

-- "Today's Coding Moments" (BadgeSummaryTask.jsx): the child's own, then the class's.
local function momentsView(view, task)
	local body = view.body
	count(body, task)
	table.insert(body, text(tostring(task.heading or task.title or ""), { size = 25, title = true, colour = "purple" }))
	for _, item in ipairs(wordsOf(task)) do
		table.insert(body, item)
	end
	local mine = core.moments(class.lesson, class.badges, class.uid)
	if #mine > 0 then
		table.insert(body, text("Your coding moments", { size = 18, title = true, colour = "strong" }))
		table.insert(body, { kind = "stickers", moments = mine })
		table.insert(body, text("The whole class", { size = 18, title = true, colour = "strong" }))
	else
		table.insert(
			body,
			text("Every coder's moments look different — here's what the class celebrated today.")
		)
	end
	local rows = core.wall(class.lesson, class.badges, class.names)
	if #rows > 0 then
		table.insert(body, { kind = "wall", rows = rows })
	else
		table.insert(body, text("Coding moments will appear here as they're celebrated.", { colour = "grey" }))
	end
end

local TASK_VIEWS = {
	studio = studioView,
	choice = choiceView,
	answer = answerView,
	slide = slideView,
	intro = introView,
	moments = momentsView,
}

local function classView()
	local folder = core.folderName(class.lesson)
	local screen = screenOf(class)
	local view = { screen = screen, name = class.name, menu = true, body = {} }
	view.help = class.node.needsHelp and "asked" or "ask"
	view.task = tostring(class.live.taskId)
	view.award = class.award
	local body = view.body
	if class.offline then
		view.banner = "No internet. Trying again..."
	elseif class.note then
		view.banner = class.note
	end
	local welcome = "You're in, " .. class.name
	local today = text("Today: " .. tostring(class.lesson.title or ""), { bold = true })

	if overlay == "menu" then
		view.screen = "menu"
		if #core.moments(class.lesson, class.badges, class.uid) > 0 then
			table.insert(body, pressable("🎖️ Coding moments", "moments"))
		end
		table.insert(body, pressable("Change my name", "askName"))
		if folder then
			table.insert(body, pressable("Build the start again", "askRebuild"))
		end
		table.insert(body, pressable("Leave class", "leave"))
		table.insert(body, pressable("Back", "back"))
	elseif overlay == "moments" then
		view.screen = "myMoments"
		table.insert(body, text("Your coding moments", { title = true, colour = "purple" }))
		table.insert(body, { kind = "stickers", moments = core.moments(class.lesson, class.badges, class.uid) })
		table.insert(body, pressable("Back", "back"))
	elseif overlay == "name" then
		view.screen = "rename"
		table.insert(
			body,
			card("Change my name", {
				text("Your first name", { bold = true }),
				{ kind = "input", key = "name" },
				pressable("Save", "saveName", { style = "primary" }),
				pressable("Back", "back"),
			})
		)
	elseif overlay == "rebuild" then
		view.screen = "rebuild"
		table.insert(
			body,
			card("Start '" .. tostring(folder) .. "' again?", {
				text("Your changes inside that folder go. Undo (Ctrl+Z) brings them back."),
				pressable("Yes, build it again", "rebuild", { style = "primary" }),
				pressable("Back", "back"),
			})
		)
	elseif needsNewPanel(class) then
		view.screen = "old"
		table.insert(
			body,
			card("Your LaunchPad panel is old", {
				text("Get the new one. Copy this into your web browser:"),
				{ kind = "address", text = "launchpadcoding.com/roblox/LaunchPad.lua" },
				text(
					"Save it over the old file, then close Studio and open it again. Ask a grown-up or your tutor if you're not sure.",
					{ size = 17, colour = "grey" }
				),
			})
		)
		view.footer = { pressable("Carry on for now", "carryOn") }
	elseif screen == "eyes" then
		view.dark, view.menu = true, false
		table.insert(body, { kind = "gap", height = 50 })
		table.insert(body, { kind = "symbol", symbol = "👀", dark = true })
		table.insert(body, text("Eyes on your tutor", { size = 28, title = true, colour = "white", centre = true }))
		table.insert(body, text("Watch the shared screen. Your work is safe.", { colour = "white", centre = true }))
	elseif screen == "build" then
		table.insert(
			body,
			card(welcome, {
				today,
				text("Open a new Baseplate, then press:"),
				pressable("Build the start", "build", { style = "primary", tall = true }),
				text(
					"Adds the " .. folder .. " folder to this place. Nothing else is touched.",
					{ size = 17, colour = "grey" }
				),
			})
		)
	elseif screen == "ready" or screen == "waiting" then
		table.insert(
			body,
			card(welcome, {
				today,
				text(screen == "ready" and "The start is ready. Wait for your tutor." or "Wait for your tutor to start."),
			})
		)
	else
		TASK_VIEWS[screen](view, (core.findTask(class.lesson, class.live.taskId)))
	end
	if overlay == nil then
		local hint = hintShowing(class)
		if hint then
			table.insert(body, 1, { kind = "tutorHint", text = hint.text })
		elseif not view.dark and class.node.needsHelp and class.node.helpSeenAt then
			table.insert(body, 1, text("Your tutor is on it.", { bold = true, colour = "green" }))
		end
	end
	return view
end

local function render()
	if panel then
		panel.draw(class and classView() or joinView())
	end
end

---------------------------------------- the class -------------------------------------------

local function studentPath(c)
	return "sessions/" .. c.sessionKey .. "/students/" .. c.uid
end

local function current(c)
	return class == c and c.generation == generation
end

local function closeStreams(c)
	for _, key in ipairs({ "codeStream", "nodeStream", "badgeStream" }) do
		if c[key] then
			c[key].close()
			c[key] = nil
		end
	end
end

-- Back to the join screen.
local function drop(words)
	local c = class
	generation = generation + 1
	class = nil
	overlay = nil
	busy = false
	message = words
	plugin:SetSetting(CODE_SETTING, "")
	if c then
		closeStreams(c)
	end
	panel.inputs.code = ""
	panel.inputs.name = savedName()
	render()
end

local function classOver()
	drop("Class finished. Nice work!")
end

local function setOffline(c, offline)
	if c.offline ~= offline then
		c.offline = offline
		render()
	end
end

-- Keeps a field the panel is about to send, so a reply cannot undo what the child just did.
local function mirror(node, path, value)
	local taskId, field = string.match(path, "^panelSteps/([^/]+)/(%a+)$")
	if value == NULL then
		value = nil
	elseif value == NOW then
		value = true
	end
	if not taskId then
		node[path] = value
		return
	end
	local steps = {}
	if type(node.panelSteps) == "table" then
		for key, record in pairs(node.panelSteps) do
			local id = type(key) == "number" and tostring(key - 1) or key
			steps[id] = record
		end
	end
	steps[taskId] = steps[taskId] or {}
	steps[taskId][field] = value
	node.panelSteps = steps
end

-- True if the code still opens this class. Ends the class on screen if it does not.
local function checkStillOn(c)
	local ok, live = net.request("GET", "robloxCodes/" .. c.code .. "/live")
	if not current(c) then
		return false
	end
	if (ok and live == nil) or (not ok and live == "denied") then
		classOver()
		return false
	end
	return ok
end

-- The tutor removed the child (or the class restarted, which also ends the code).
local function removed(c)
	if checkStillOn(c) then
		drop("Your tutor took you out of the class. Ask them, then join again.")
	end
end

-- An answer can save and its reply be lost: is the one we were unsure of on the node?
local function landed(c, node)
	local unsure = c.unsure
	return unsure ~= nil
		and unsure.task == tostring(c.live.taskId)
		and node.lastRunStatus == "submitted"
		and tostring(node.currentAnswer) == unsure.answer
end

local function readNode(c)
	local writes = c.writes
	local ok, node = net.request("GET", studentPath(c))
	if not current(c) then
		return
	end
	if writes ~= c.writes then
		readNode(c) -- an answer was sent meanwhile, so this may be from before it
		return
	end
	if not ok then
		setOffline(c, node == "offline")
		return
	end
	if type(node) ~= "table" or node.displayName == nil then
		removed(c)
		return
	end
	for path, value in pairs(c.outbox) do
		mirror(node, path, value)
	end
	if landed(c, node) then
		c.answeredTask = c.unsure.task
		c.attempts[c.unsure.task] = nil -- count the tries again
		c.unsure = nil
		if c.note == NOT_SENT then
			c.note = nil
		end
	end
	c.node = node
	c.offline = false
	render()
end

-- Sends what is waiting. Never writes a node the tutor has taken away.
local function flush(c, beat)
	if c.flushing then
		c.again = true
		return
	end
	if not beat and next(c.outbox) == nil then
		return
	end
	c.flushing = true
	local ok, name = net.request("GET", studentPath(c) .. "/displayName")
	if current(c) and ok and name == nil then
		c.flushing = false
		removed(c)
		return
	end
	if current(c) and ok then
		local sent, body = {}, {}
		for path, value in pairs(c.outbox) do
			sent[path] = value
			body[path] = value
		end
		if beat then
			body.panelSeenAt = NOW
			body.online = true
		end
		local wrote, problem = net.request("PATCH", studentPath(c), body)
		if wrote then
			for path, value in pairs(sent) do
				if c.outbox[path] == value then
					c.outbox[path] = nil
				end
			end
		end
		if current(c) then
			setOffline(c, not wrote and problem == "offline")
		end
	elseif current(c) then
		setOffline(c, name == "offline")
	end
	c.flushing = false
	if c.again and current(c) then
		c.again = false
		flush(c, false)
	end
end

local function write(fields)
	local c = class
	for path, value in pairs(fields) do
		c.outbox[path] = value
		mirror(c.node, path, value)
	end
	render()
	task.spawn(flush, c, false)
end

-- Shows the next new badge, unless it was taken back or the panel is shut.
local function showAward(c)
	while not c.award and #c.awards > 0 and widget.Enabled do
		local award = table.remove(c.awards, 1)
		for _, held in ipairs(core.awards(c.badges, c.uid)) do
			if held.key == award.key then
				c.award = (core.badge(c.lesson, award))
			end
		end
		if c.award then
			render()
			task.delay(AWARD_SHOWN, function()
				c.award = nil
				if current(c) then
					render()
					showAward(c)
				end
			end)
		end
	end
end

-- The names on the class wall, only while that slide is up. "A coder" is the website's word for a
-- child who has left.
local function readNames(c)
	for _, award in ipairs(core.awards(c.badges)) do
		if screenOf(c) ~= "moments" then
			return
		end
		if not c.names[award.student] then
			local ok, name = net.request("GET", "sessions/" .. c.sessionKey .. "/students/" .. award.student .. "/displayName")
			if not current(c) then
				return
			end
			if ok then
				c.names[award.student] = str(name) or "A coder"
				render()
			end
		end
	end
end

-- The tutor's awards. The ones there on joining are not news: they are only in the menu.
local function readBadges(c)
	if c.readingBadges then
		c.badgesAgain = true
		return
	end
	c.readingBadges = true
	repeat
		c.badgesAgain = false
		local ok, badges = net.request("GET", "sessions/" .. c.sessionKey .. "/badges")
		if ok and current(c) then
			c.badges = type(badges) == "table" and badges or {}
			local first = c.seenAwards == nil
			c.seenAwards = c.seenAwards or {}
			for _, award in ipairs(core.awards(c.badges, c.uid)) do
				if not first and not c.seenAwards[award.key] and c.live.state ~= "waiting" then
					table.insert(c.awards, award)
				end
				c.seenAwards[award.key] = true
			end
			render()
			showAward(c)
			readNames(c)
		end
	until not c.badgesAgain or not current(c)
	c.readingBadges = false
end

local function setLive(c, live)
	local moved = not c.live or tostring(c.live.taskId) ~= tostring(live.taskId)
	c.live = live
	if moved then
		c.answeredTask, c.hintsOpen, c.typedAt, c.unsure = nil, false, nil, nil
		c.note = nil
		c.names = {}
		panel.inputs.answer = ""
		-- The tutor's page clears these for the new task; a late write must not put them back.
		for _, path in ipairs({ "currentDraft", "studentHint", "needsHelp", "helpSeenAt" }) do
			c.outbox[path] = nil
		end
		task.spawn(readNode, c)
		task.spawn(readBadges, c)
	end
	render()
end

local function decodeLesson(source)
	local ok, lesson = pcall(function()
		return HttpService:JSONDecode(source)
	end)
	if ok and type(lesson) == "table" and type(lesson.tasks) == "table" then
		return lesson
	end
	return nil
end

-- full: the whole code node, lesson included; otherwise just what the class is doing now.
local function readClass(c, full)
	if c.reading then
		c.readAgain = true
		c.fullAgain = c.fullAgain or full
		return
	end
	c.reading = true
	local ok, data = net.request("GET", "robloxCodes/" .. c.code .. (full and "" or "/live"))
	c.reading = false
	if not current(c) then
		return
	end
	if (ok and data == nil) or (not ok and data == "denied") then
		classOver()
		return
	end
	if not ok then
		setOffline(c, true)
		return
	end
	c.offline = false
	if full then
		if data.sessionKey ~= c.sessionKey then
			classOver()
			return
		end
		c.lesson = decodeLesson(data.lesson) or c.lesson
	end
	local live = full and data.live or data
	if type(live) == "table" then
		setLive(c, live)
	end
	if c.readAgain then
		local again = c.fullAgain
		c.readAgain, c.fullAgain = false, false
		readClass(c, again)
	end
end

local function openStreams(c)
	closeStreams(c)
	c.streamsAt = os.time()
	c.codeStream = net.stream("robloxCodes/" .. c.code, function(words)
		if current(c) then
			local lessonToo = string.find(words, '"/lesson"', 1, true) or string.find(words, '"lesson":', 1, true)
			task.spawn(readClass, c, lessonToo ~= nil)
		end
	end)
	c.nodeStream = net.stream(studentPath(c), function(words)
		-- The panel's own "still here" writes are not news.
		if current(c) and not string.find(words, '"panelSeenAt"', 1, true) then
			task.spawn(readNode, c)
		end
	end)
	-- Asked for last: if Studio has no room for a third, the badges still come with each poll.
	c.badgeStream = net.stream("sessions/" .. c.sessionKey .. "/badges", function()
		if current(c) then
			task.spawn(readBadges, c)
		end
	end)
end

-- What is typed so far, for the tutor; nothing once it is the same as the answer sent.
local function saveDraft(c)
	local found = core.findTask(c.lesson, c.live.taskId)
	local state, answer = quizState(c)
	-- Saved during a Pause too: the tutor still wants the words.
	if not found or found.screen ~= "answer" or (state ~= "open" and state ~= "wrong") then
		c.typedAt = nil
		return
	end
	local words = panel.inputs.answer or ""
	local same = core.trim(words) == "" or core.trim(words) == answer
	if same and not c.node.currentDraft then
		c.typedAt = nil
		return
	end
	write({
		currentDraft = same and NULL or { taskId = found.id, text = core.cut(words, core.DRAFT_MAX), at = NOW },
	})
	c.typedAt = nil
end

-- Tells the tutor their hint is on the child's screen (studentHint, as the website does), and
-- takes it back while it is not.
local function reportHint(c)
	local hint = widget.Enabled and overlay == nil and hintShowing(c)
	local said = c.node.studentHint
	if not hint then
		if said then
			write({ studentHint = NULL })
		end
		return
	end
	if type(said) == "table" and said.text == hint.text then
		return
	end
	write({
		studentHint = {
			text = hint.text,
			source = "override",
			failStreak = 0,
			taskId = tostring(c.live.taskId),
			at = NOW,
		},
	})
end

local function run(c)
	openStreams(c)
	task.spawn(readBadges, c)
	local beat, poll, full = os.time(), os.time(), os.time()
	while current(c) do
		task.wait(1)
		if not current(c) then
			break
		end
		local now = os.time()
		local streaming = c.codeStream and c.codeStream.alive and c.nodeStream and c.nodeStream.alive
		local age = now - c.streamsAt
		local broken = (c.codeStream and c.codeStream.dead) or (c.nodeStream and c.nodeStream.dead)
		if age > STREAM_RENEW or (broken and age > STREAM_RETRY) then
			openStreams(c)
		end
		if now - beat >= HEARTBEAT then
			beat = now
			task.spawn(flush, c, true)
		end
		if now - full >= FULL_READ then
			full, poll = now, now
			task.spawn(readClass, c, true)
			task.spawn(readNode, c)
			task.spawn(readBadges, c)
		elseif now - poll >= ((streaming and not c.offline) and POLL_STREAMING or POLL_ALONE) then
			poll = now
			task.spawn(readClass, c, false)
			task.spawn(readNode, c)
			task.spawn(readBadges, c)
			if next(c.outbox) ~= nil then
				task.spawn(flush, c, false)
			end
		end
		if c.typedAt and os.clock() - c.typedAt >= DRAFT_QUIET then
			saveDraft(c)
		end
		reportHint(c)
		showAward(c)
		render() -- the child may have built, deleted or undone the start
	end
end

local CANT_REACH = "Can't reach LaunchPad. Check the internet. If Studio asks, press Allow."
local WRONG_CODE = "That code isn't today's."

-- Returns the class, or nil and why not.
local function enter(code, name)
	local signedIn = net.signIn()
	if not signedIn then
		return nil, CANT_REACH
	end
	local ok, data = net.request("GET", "robloxCodes/" .. code)
	if not ok then
		return nil, data == "denied" and WRONG_CODE or CANT_REACH
	end
	if type(data) ~= "table" or type(data.sessionKey) ~= "string" or type(data.live) ~= "table" then
		return nil, WRONG_CODE
	end
	local lesson = decodeLesson(data.lesson)
	if not lesson or string.find(data.sessionKey, "[/%.#%$%[%]]") then
		return nil, "This class isn't ready. Ask your tutor."
	end
	local c = {
		code = code,
		name = name,
		uid = net.uid(),
		sessionKey = data.sessionKey,
		lesson = lesson,
		live = data.live,
		outbox = {},
		writes = 0, -- goes up as each quiz answer is sent
		attempts = {}, -- tries per task, once counted
		offline = false,
		hintGone = plugin:GetSetting(HINT_SETTING),
		badges = {}, -- the class's, as the tutor awards them
		names = {}, -- of the children on the class wall
		awards = {}, -- this child's new badges, waiting to be shown
	}
	local read, node = net.request("GET", studentPath(c))
	if not read then
		return nil, CANT_REACH
	end
	node = type(node) == "table" and node or {}
	local join = {
		displayName = name,
		joinedAt = NOW,
		online = true,
		client = "studio",
		panelVersion = PANEL_VERSION,
		panelSeenAt = NOW,
	}
	if not node.firstJoinedAt then
		join.firstJoinedAt = NOW
	end
	if not net.request("PATCH", studentPath(c), join) then
		return nil, "Couldn't join. Try again, or ask your tutor."
	end
	node.displayName = name
	c.node = node
	-- Back after closing Studio: the answer sent, or what was typed, is still theirs.
	local state, answer = core.quizState(node)
	local draft = type(node.currentDraft) == "table" and node.currentDraft or {}
	if state ~= "open" then
		c.answeredTask = tostring(c.live.taskId)
	end
	panel.inputs.answer = tostring(draft.taskId) == tostring(c.live.taskId) and str(draft.text) or answer or ""
	return c
end

---------------------------------------- buttons ---------------------------------------------

local ACTIONS = {}

function ACTIONS.join()
	local code = core.normalizeCode(panel.inputs.code)
	local name = core.cleanName(panel.inputs.name)
	if not code then
		message = "Type the 4 letters of today's code."
		return
	end
	if name == "" then
		message = "Type your first name."
		return
	end
	plugin:SetSetting(NAME_SETTING, name)
	message, busy = nil, true
	render()
	local mine = generation
	local ok, c, problem = pcall(enter, code, name)
	busy = false
	if mine ~= generation then
		return
	end
	if not ok or not c then
		message = ok and problem or CANT_REACH
		return
	end
	generation = generation + 1
	c.generation = generation
	class = c
	plugin:SetSetting(CODE_SETTING, code)
	task.spawn(run, c)
end

function ACTIONS.build(rebuild)
	local ok, problem = studio.build(class.lesson, rebuild == true)
	class.note = not ok and problem or nil
end

function ACTIONS.tick(index)
	local c = class
	local found = core.findTask(c.lesson, c.live.taskId)
	if not found then
		return
	end
	local ticks = core.ticks(core.stepsRecord(c.node.panelSteps, found.id), #found.steps)
	ticks[index] = not ticks[index]
	write({ ["panelSteps/" .. tostring(found.id) .. "/ticks"] = ticks })
end

local function setDone(value)
	local found = core.findTask(class.lesson, class.live.taskId)
	if found then
		write({ ["panelSteps/" .. tostring(found.id) .. "/doneAt"] = value })
	end
end

function ACTIONS.done()
	setDone(NOW)
end

function ACTIONS.notDone()
	setDone(NULL)
end

function ACTIONS.help()
	if not class.node.needsHelp then
		write({ needsHelp = true, helpSeenAt = NULL })
	end
end

function ACTIONS.hints()
	class.hintsOpen = not class.hintsOpen
end

function ACTIONS.gotIt()
	local hint = hintShowing(class)
	if hint then
		class.hintGone = tostring(hint.at)
		plugin:SetSetting(HINT_SETTING, class.hintGone)
		write({ studentHint = NULL })
	end
end

function ACTIONS.carryOn()
	class.carryOn = true
end

-- Sends an answer with its try for the session report, both or neither: the tutor's page marks the
-- answer only once the try is there. True when sent, or when there is no longer anything to send.
local function postAnswer(c, id, answer)
	local exists, node = net.request("GET", studentPath(c))
	local there = exists and type(node) == "table" and node.displayName ~= nil
	if exists and not there and current(c) then
		removed(c)
	end
	if not there then
		return false
	end
	-- The last send got there after all: a second tap must not write over it, or over its mark.
	if current(c) and landed(c, node) then
		return true
	end
	local session = "sessions/" .. c.sessionKey
	local log = "attemptLog/" .. c.uid .. "/" .. id
	if not c.attempts[id] then
		local listed, tries = net.request("GET", session .. "/" .. log, nil, "&shallow=true")
		if not listed then
			return false
		end
		local count = 0
		for _ in pairs(type(tries) == "table" and tries or {}) do
			count = count + 1
		end
		c.attempts[id] = count
	end
	-- Only if the class is still on this question.
	if not current(c) or tostring(c.live.taskId) ~= id then
		return true
	end
	local me = "students/" .. c.uid .. "/"
	local number = c.attempts[id] + 1
	local key = string.format("p%04d-%s", number, HttpService:GenerateGUID(false))
	c.writes = c.writes + 1
	local sent = net.request("PATCH", session, {
		[me .. "currentAnswer"] = answer,
		[me .. "currentDraft"] = NULL,
		[me .. "lastRunStatus"] = "submitted",
		[me .. "lastRunAt"] = NOW,
		[me .. "checkPassed"] = NULL,
		[log .. "/" .. key] = { submission = answer, attemptNumber = number, retries = 0, loggedAt = NOW },
	})
	c.writes = c.writes + 1
	if not sent then
		c.attempts[id] = nil -- it may have saved, so count again
		if current(c) and tostring(c.live.taskId) == id then
			c.unsure = { task = id, answer = tostring(answer) }
		end
		return false
	end
	c.unsure = nil
	c.attempts[id] = number
	if current(c) and tostring(c.live.taskId) == id then
		c.answeredTask = id
		local node = c.node
		node.currentAnswer, node.lastRunStatus, node.checkPassed, node.currentDraft = answer, "submitted", nil, nil
	end
	return true
end

local function sendAnswer(answer)
	local c = class
	local id = tostring(c.live.taskId)
	local sending = { task = id, answer = tostring(answer) }
	c.sending = sending
	c.typedAt, c.note, c.outbox.currentDraft = nil, nil, nil
	task.spawn(function()
		local ok, sent = pcall(postAnswer, c, id, answer)
		if c.sending == sending then
			c.sending = nil
		end
		if not current(c) then
			return
		end
		if not (ok and sent) and tostring(c.live.taskId) == id then
			c.note = NOT_SENT
		end
		render()
		readNode(c) -- the mark may be in already
	end)
end

function ACTIONS.choose(id)
	local found = core.findTask(class.lesson, class.live.taskId)
	local state, answer = quizState(class)
	-- After a miss, a different one.
	if (state == "open" or state == "wrong") and tostring(id) ~= answer and core.optionText(found, id) then
		sendAnswer(id)
	end
end

function ACTIONS.submit()
	local words = core.cut(core.trim(panel.inputs.answer), core.ANSWER_MAX)
	local state, answer = quizState(class)
	if (state == "open" or state == "wrong") and words ~= "" and words ~= answer then
		sendAnswer(words)
	end
end

function ACTIONS.menu()
	overlay = overlay == nil and "menu" or nil
end

function ACTIONS.moments()
	overlay = "moments"
end

function ACTIONS.back()
	overlay = nil
end

function ACTIONS.askName()
	overlay = "name"
	panel.inputs.name = class.name
end

function ACTIONS.saveName()
	local name = core.cleanName(panel.inputs.name)
	if name == "" then
		return
	end
	overlay = nil
	class.name = name
	plugin:SetSetting(NAME_SETTING, name)
	write({ displayName = name })
end

function ACTIONS.askRebuild()
	overlay = "rebuild"
end

function ACTIONS.rebuild()
	overlay = nil
	ACTIONS.build(true)
end

local function goOffline(c)
	net.request("PATCH", studentPath(c), { online = NULL, studentHint = NULL })
end

function ACTIONS.leave()
	local c = class
	drop(nil)
	-- Only if the node is still there, so leaving never recreates one.
	local ok, name = net.request("GET", studentPath(c) .. "/displayName")
	if ok and name ~= nil then
		goOffline(c)
	end
end

local working = false
act = function(name, arg)
	if working or not ACTIONS[name] then
		return
	end
	working = true
	task.spawn(function()
		local ok, problem = pcall(ACTIONS[name], arg)
		working = false
		if not ok then
			busy = false
			warn("[LaunchPad] " .. string.gsub(tostring(problem), "auth=[^&%s\"]+", "auth=..."))
		end
		render()
	end)
end

---------------------------------------- start -----------------------------------------------

panel = ui.create(widget, act, function()
	if class then
		class.typedAt = os.clock()
	end
end)
panel.inputs.name = savedName()
panel.inputs.code = core.normalizeCode(plugin:GetSetting(CODE_SETTING)) or ""
render()

toolbarButton.Click:Connect(function()
	widget.Enabled = not widget.Enabled
end)
widget:GetPropertyChangedSignal("Enabled"):Connect(function()
	toolbarButton:SetActive(widget.Enabled)
end)
toolbarButton:SetActive(widget.Enabled)

plugin.Unloading:Connect(function()
	local c = class
	generation = generation + 1
	class = nil
	if c then
		closeStreams(c)
		pcall(goOffline, c) -- best effort; the tutor's 45 second rule covers the rest
	end
end)
