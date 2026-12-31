-- LaunchPad panel for Roblox Studio (Headstart Coding).
-- Join today's class with a 4-letter code, then follow the steps beside your game.
--
-- The data it shares with the website: docs/architecture/roblox-panel.md.
-- What it sends: the first name you type, your ticks, "I've done it", "I'm stuck" and quiz
-- answers, under its own throwaway sign-in. It never sends your Roblox name, your scripts or
-- anything else about your place or PC. It never runs code it gets from the internet.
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
local PANEL_VERSION = "1.0"

local HEARTBEAT = 15 -- seconds
local POLL_STREAMING = 20 -- how often to ask anyway while the live stream works
local POLL_ALONE = 3 -- how often to ask when it does not
local FULL_READ = 60
local STREAM_RETRY = 30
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

function core.cleanName(text)
	local name = string.gsub(tostring(text or ""), "%c", " ")
	name = string.gsub(name, "%s+", " ")
	name = string.match(name, "^%s*(.-)%s*$")
	-- At most 30 characters as the database counts them, never cutting one in half.
	local out, used = {}, 0
	local ok = pcall(function()
		for _, point in utf8.codes(name) do
			local size = point > 0xFFFF and 2 or 1
			if used + size > core.NAME_MAX then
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

-- Which screen the class is on: "build", "ready", "waiting", "eyes", "studio" or "choice".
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
	if task.screen == "choice" then
		return "choice"
	end
	return "eyes" -- "watch", "answer" (not in Step 1) and anything newer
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

local PURPLE = Color3.fromRGB(98, 34, 204)
local DEEP = Color3.fromRGB(75, 27, 158)
local ORANGE = Color3.fromRGB(180, 83, 9)
local GREEN = Color3.fromRGB(26, 115, 68)
local INK = Color3.fromRGB(26, 24, 48)
local GREY = Color3.fromRGB(105, 102, 128)
local PALE = Color3.fromRGB(233, 225, 251)
local WHITE = Color3.fromRGB(255, 255, 255)
local CARD = Color3.fromRGB(255, 244, 214)
local CODE_BACK = Color3.fromRGB(32, 35, 49)
local CODE_INK = Color3.fromRGB(134, 239, 172)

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

local function outline(item, colour)
	new("UIStroke", { Color = colour, Thickness = 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, item)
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
		Font = Enum.Font.SourceSans,
		TextSize = 17,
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

local function button(parent, item, act)
	local styles = {
		primary = { ORANGE, WHITE, item.tall and 72 or 56, item.tall and 26 or 22 },
		secondary = { WHITE, PURPLE, 38, 17 },
	}
	local style = styles[item.style or "secondary"]
	local b = new("TextButton", {
		BackgroundColor3 = style[1],
		BorderSizePixel = 0,
		Size = UDim2.new(1, 0, 0, style[3]),
		Font = Enum.Font.SourceSansBold,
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

function DRAW.text(parent, item)
	label(parent, item.text, {
		TextSize = item.size or 17,
		Font = item.bold and Enum.Font.SourceSansBold or Enum.Font.SourceSans,
		TextColor3 = item.colour == "purple" and PURPLE
			or item.colour == "grey" and GREY
			or item.colour == "green" and GREEN
			or item.colour == "white" and WHITE
			or INK,
		TextXAlignment = item.centre and Enum.TextXAlignment.Center or Enum.TextXAlignment.Left,
	})
end

function DRAW.gap(parent, item)
	box(parent, item.height)
end

local function codeBox(parent, text)
	local code = label(parent, text, {
		BackgroundTransparency = 0,
		BackgroundColor3 = CODE_BACK,
		TextColor3 = CODE_INK,
		Font = Enum.Font.Code,
		TextSize = 14,
	})
	corner(code, 6)
	pad(code, 8, 8)
end

function DRAW.code(parent, item)
	codeBox(parent, item.text)
end

function DRAW.progress(parent, item)
	local back = box(parent, 6, { BackgroundTransparency = 0, BackgroundColor3 = PALE })
	corner(back, 3)
	local fill = box(back, 6, { BackgroundTransparency = 0, BackgroundColor3 = PURPLE })
	fill.Size = UDim2.new(item.part, 0, 1, 0)
	corner(fill, 3)
end

function DRAW.step(parent, item, act)
	local row = box(parent, 26, { AutomaticSize = Enum.AutomaticSize.Y })
	local tick = new("TextButton", {
		Size = UDim2.fromOffset(26, 26),
		BackgroundColor3 = item.ticked and GREEN or WHITE,
		BorderSizePixel = 0,
		Font = Enum.Font.SourceSansBold,
		TextSize = 22,
		TextColor3 = WHITE,
		Text = item.ticked and "✓" or "",
	}, row)
	corner(tick, 6)
	outline(tick, item.ticked and GREEN or GREY)
	local words = box(row, 0, { AutomaticSize = Enum.AutomaticSize.Y })
	words.Position = UDim2.fromOffset(36, 0)
	words.Size = UDim2.new(1, -36, 0, 0)
	column(words, 6)
	label(words, item.text, { TextColor3 = item.ticked and GREY or INK, LayoutOrder = 1 })
	if item.code then
		local holder = box(words, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = 2 })
		codeBox(holder, item.code)
	end
	tick.Activated:Connect(function()
		act("tick", item.index)
	end)
end

function DRAW.option(parent, item, act)
	local b = new("TextButton", {
		Size = UDim2.new(1, 0, 0, 40),
		AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundColor3 = item.selected and PALE or Color3.fromRGB(245, 241, 253),
		BorderSizePixel = 0,
		Font = Enum.Font.Code,
		TextSize = 15,
		TextColor3 = INK,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		Text = item.text,
	}, parent)
	corner(b)
	pad(b, 12, 10)
	outline(b, item.selected and PURPLE or Color3.fromRGB(200, 190, 232))
	b.Activated:Connect(function()
		act("choose", item.id)
	end)
end

function DRAW.card(parent, item)
	local card = box(parent, 0, {
		AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundTransparency = 0,
		BackgroundColor3 = CARD,
	})
	corner(card)
	pad(card, 12, 10)
	column(card, 4)
	label(card, item.title, { Font = Enum.Font.SourceSansBold, TextSize = 19, TextColor3 = ORANGE })
	for _, line in ipairs(item.lines) do
		label(card, line)
	end
end

function DRAW.input(parent, item, _, inputs)
	local field = new("TextBox", {
		Size = UDim2.new(1, 0, 0, item.big and 52 or 40),
		BackgroundColor3 = WHITE,
		BorderSizePixel = 0,
		Font = item.big and Enum.Font.Code or Enum.Font.SourceSans,
		TextSize = item.big and 28 or 19,
		TextColor3 = INK,
		ClearTextOnFocus = false,
		PlaceholderText = item.placeholder or "",
		Text = inputs[item.key] or "",
	}, parent)
	corner(field)
	outline(field, GREY)
	field:GetPropertyChangedSignal("Text"):Connect(function()
		if item.big then
			local upper = string.upper(field.Text)
			if upper ~= field.Text then
				field.Text = upper
				return
			end
		end
		inputs[item.key] = field.Text
	end)
end

function DRAW.button(parent, item, act)
	button(parent, item, act)
end

function DRAW.badge(parent, item)
	local holder = box(parent, 70)
	local circle = new("TextLabel", {
		Size = UDim2.fromOffset(70, 70),
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.fromScale(0.5, 0),
		BackgroundColor3 = item.dark and DEEP or GREEN,
		BorderSizePixel = 0,
		Font = Enum.Font.SourceSansBold,
		TextSize = item.dark and 44 or 48,
		TextColor3 = WHITE,
		Text = item.symbol,
	}, holder)
	corner(circle, 35)
	if item.dark then
		outline(circle, WHITE)
	end
end

function ui.create(widget, act)
	local inputs = {}
	local root = box(widget, 0, { BackgroundTransparency = 0, BackgroundColor3 = WHITE })
	root.Size = UDim2.fromScale(1, 1)
	local last, lastScreen, scroll = nil, nil, nil

	local function draw(view)
		local signature = HttpService:JSONEncode(view)
		if signature == last then
			return
		end
		last = signature
		local position = scroll and view.screen == lastScreen and scroll.CanvasPosition
		lastScreen = view.screen
		root:ClearAllChildren()
		root.BackgroundColor3 = view.dark and DEEP or WHITE

		local header = box(root, HEADER, { BackgroundTransparency = 0, BackgroundColor3 = PURPLE })
		label(header, "LaunchPad", {
			Position = UDim2.fromOffset(14, 0),
			Size = UDim2.new(0, 120, 1, 0),
			AutomaticSize = Enum.AutomaticSize.None,
			Font = Enum.Font.SourceSansBold,
			TextSize = 21,
			TextColor3 = WHITE,
		})
		if view.name then
			label(header, view.name, {
				Position = UDim2.fromOffset(136, 0),
				Size = UDim2.new(1, view.menu and -192 or -148, 1, 0),
				AutomaticSize = Enum.AutomaticSize.None,
				TextColor3 = WHITE,
				TextTruncate = Enum.TextTruncate.AtEnd,
				TextXAlignment = Enum.TextXAlignment.Right,
			})
		end
		if view.menu then
			local more = new("TextButton", {
				AnchorPoint = Vector2.new(1, 0.5),
				Position = UDim2.new(1, -8, 0.5, 0),
				Size = UDim2.fromOffset(38, 28),
				BackgroundColor3 = DEEP,
				BorderSizePixel = 0,
				Font = Enum.Font.SourceSansBold,
				TextSize = 22,
				TextColor3 = WHITE,
				Text = "•••",
			}, header)
			corner(more, 6)
			more.Activated:Connect(function()
				act("menu")
			end)
		end

		local top = HEADER
		if view.banner then
			local banner = label(root, view.banner, {
				Position = UDim2.fromOffset(0, top),
				Size = UDim2.new(1, 0, 0, BANNER),
				AutomaticSize = Enum.AutomaticSize.None,
				BackgroundTransparency = 0,
				BackgroundColor3 = CARD,
				TextSize = 15,
				TextXAlignment = Enum.TextXAlignment.Center,
			})
			banner.ZIndex = 2
			top = top + BANNER
		end

		local footerHeight = 0
		if view.footer then
			local footer = box(root, 0, { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1) })
			pad(footer, 14, 8)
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
						TextSize = 14,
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
			CanvasSize = UDim2.new(),
			AutomaticCanvasSize = Enum.AutomaticSize.Y,
			ScrollingDirection = Enum.ScrollingDirection.Y,
		}, root)
		pad(scroll, 14, 14)
		column(scroll, 10)
		for index, item in ipairs(view.body) do
			-- A holder per item keeps them in order.
			local holder = box(scroll, 0, { AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = index })
			DRAW[item.kind](holder, item, act, inputs)
		end
		if position then
			scroll.CanvasPosition = position
		end
	end

	return { draw = draw, inputs = inputs }
end

----------------------------------------------------------------------------------------------
-- main: what the child sees, and what happens when they press something
----------------------------------------------------------------------------------------------

local NAME_SETTING = "LaunchPadName"
local CODE_SETTING = "LaunchPadCode"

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

local function joinView()
	local body = {
		text("Today's class code", { bold = true }),
		{ kind = "input", key = "code", big = true, placeholder = "ABCD" },
		text("Your first name", { bold = true }),
		{ kind = "input", key = "name" },
		{ kind = "gap", height = 8 },
		pressable(busy and "Joining..." or "Join", "join", { style = "primary" }),
		text("A new code each class.", { size = 15, colour = "grey", centre = true }),
	}
	if message then
		table.insert(body, 1, { kind = "card", title = message, lines = {} })
	end
	return { screen = "join", body = body }
end

local function stuckCard(body, task)
	if not class.node.needsHelp then
		return
	end
	local lines = { "Keep trying while you wait." }
	for _, hint in ipairs((task and type(task.stuck) == "table") and task.stuck or {}) do
		table.insert(lines, "• " .. tostring(hint))
	end
	local title = class.node.helpSeenAt and "Your tutor is on it." or "Your tutor knows."
	table.insert(body, { kind = "card", title = title, lines = lines })
end

local function stuckButton()
	if class.node.needsHelp then
		return pressable("I'm OK now", "ok")
	end
	return pressable("I'm stuck", "stuck")
end

local function heading(body, task, index, total)
	table.insert(body, text(string.upper(tostring(task.label or "")), { size = 14, bold = true, colour = "purple" }))
	table.insert(body, text(tostring(task.title or ""), { size = 22, bold = true }))
	table.insert(body, { kind = "progress", part = index / math.max(total, 1) })
end

local function studioView(view, task, index, total)
	local body = view.body
	local record = core.stepsRecord(class.node.panelSteps, task.id)
	if record and record.doneAt then
		view.screen = "done"
		stuckCard(body, task)
		table.insert(body, { kind = "badge", symbol = "✓" })
		table.insert(body, text("Nice one, " .. class.name .. "!", { size = 24, bold = true, centre = true }))
		table.insert(body, text("Show your tutor, or wait here for the next task.", { centre = true }))
		view.footer = { pressable("Not finished yet", "notDone"), stuckButton() }
		return
	end
	stuckCard(body, task)
	heading(body, task, index, total)
	if task.explainer then
		table.insert(body, text(tostring(task.explainer)))
	end
	local steps = type(task.steps) == "table" and task.steps or {}
	local ticks = core.ticks(record, #steps)
	for i, step in ipairs(steps) do
		table.insert(body, {
			kind = "step",
			index = i,
			text = tostring(step.text or ""),
			code = step.code and tostring(step.code) or nil,
			ticked = ticks[i],
		})
	end
	table.insert(body, text("Tap a box when you have done it.", { size = 15, colour = "grey" }))
	if task.checkIt then
		table.insert(body, text("Check it: " .. tostring(task.checkIt), { bold = true }))
	end
	view.footer = {
		pressable("I've done it", "done", { style = "primary", tall = true }),
		stuckButton(),
		{ kind = "note", text = "Your tutor moves the class on." },
	}
end

local function choiceView(view, task, index, total)
	local body = view.body
	stuckCard(body, task)
	heading(body, task, index, total)
	table.insert(body, text(tostring(task.question or ""), { size = 20, bold = true }))
	if task.code then
		table.insert(body, { kind = "code", text = tostring(task.code) })
	end
	local node = class.node
	local locked = node.lastRunStatus == "submitted" and node.currentAnswer
	local chosen = locked or class.chosen
	for _, option in ipairs(type(task.options) == "table" and task.options or {}) do
		table.insert(body, {
			kind = "option",
			id = option.id,
			text = tostring(option.text or ""),
			selected = chosen == option.id,
		})
	end
	if locked then
		table.insert(body, text("Locked in. Watch for the next one!", { bold = true, colour = "green" }))
		view.footer = { stuckButton() }
	else
		view.footer = {
			pressable(busy and "Locking..." or "Lock it in", "lock", { style = "primary" }),
			stuckButton(),
		}
	end
end

local function classView()
	local folder = core.folderName(class.lesson)
	local screen = core.screen(class.lesson, class.live, studio.built(folder))
	local view = { screen = screen, name = class.name, menu = true, body = {} }
	local body = view.body
	if class.offline then
		view.banner = "No internet. Trying again..."
	elseif class.note then
		view.banner = class.note
	end

	if overlay == "menu" then
		view.screen = "menu"
		table.insert(body, pressable("Change my name", "askName"))
		if folder then
			table.insert(body, pressable("Build the start again", "askRebuild"))
		end
		table.insert(body, pressable("Leave class", "leave"))
		table.insert(body, pressable("Back", "back"))
	elseif overlay == "name" then
		view.screen = "rename"
		table.insert(body, text("Your first name", { bold = true }))
		table.insert(body, { kind = "input", key = "name" })
		table.insert(body, pressable("Save", "saveName", { style = "primary" }))
		table.insert(body, pressable("Back", "back"))
	elseif overlay == "rebuild" then
		view.screen = "rebuild"
		table.insert(body, text("Start '" .. tostring(folder) .. "' again?", { size = 20, bold = true }))
		table.insert(body, text("Your changes inside that folder go. Undo (Ctrl+Z) brings them back."))
		table.insert(body, pressable("Yes, build it again", "rebuild", { style = "primary" }))
		table.insert(body, pressable("Back", "back"))
	elseif screen == "eyes" then
		view.dark, view.menu = true, false
		table.insert(body, { kind = "gap", height = 50 })
		table.insert(body, { kind = "badge", symbol = "👀", dark = true })
		table.insert(body, text("Eyes on your tutor", { size = 28, bold = true, colour = "white", centre = true }))
		table.insert(body, text("Watch the shared screen. Your work is safe.", { colour = "white", centre = true }))
	elseif screen == "build" then
		table.insert(body, text("You're in, " .. class.name, { size = 26, bold = true, colour = "green" }))
		table.insert(body, text("Today: " .. tostring(class.lesson.title or ""), { size = 19, bold = true }))
		table.insert(body, text("Open a new Baseplate, then press:"))
		table.insert(body, pressable("Build the start", "build", { style = "primary", tall = true }))
		table.insert(
			body,
			text("Adds the " .. folder .. " folder to this place. Nothing else is touched.", { size = 15, colour = "grey" })
		)
	elseif screen == "ready" or screen == "waiting" then
		table.insert(body, text("You're in, " .. class.name, { size = 26, bold = true, colour = "green" }))
		table.insert(body, text("Today: " .. tostring(class.lesson.title or ""), { size = 19, bold = true }))
		table.insert(
			body,
			text(screen == "ready" and "The start is ready. Wait for your tutor." or "Wait for your tutor to start.")
		)
	else
		local task, index, total = core.findTask(class.lesson, class.live.taskId)
		if screen == "studio" then
			studioView(view, task, index, total)
		else
			choiceView(view, task, index, total)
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
	for _, key in ipairs({ "codeStream", "nodeStream" }) do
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

local function readNode(c)
	local ok, node = net.request("GET", studentPath(c))
	if not current(c) then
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

local function setLive(c, live)
	local moved = not c.live or tostring(c.live.taskId) ~= tostring(live.taskId)
	c.live = live
	if moved then
		c.chosen = nil
		c.note = nil
		-- The tutor's page clears these for the new task; a late write must not put them back.
		for _, path in ipairs({ "currentAnswer", "currentDraft", "lastRunStatus", "needsHelp", "helpSeenAt" }) do
			c.outbox[path] = nil
		end
		task.spawn(readNode, c)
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
end

local function run(c)
	openStreams(c)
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
		elseif now - poll >= ((streaming and not c.offline) and POLL_STREAMING or POLL_ALONE) then
			poll = now
			task.spawn(readClass, c, false)
			task.spawn(readNode, c)
			if next(c.outbox) ~= nil then
				task.spawn(flush, c, false)
			end
		end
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
		offline = false,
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

function ACTIONS.stuck()
	write({ needsHelp = true, helpSeenAt = NULL })
end

function ACTIONS.ok()
	write({ needsHelp = NULL, helpSeenAt = NULL })
end

function ACTIONS.choose(id)
	local c = class
	if c.node.lastRunStatus == "submitted" and c.node.currentAnswer then
		return
	end
	local found = core.findTask(c.lesson, c.live.taskId)
	local words = found and core.optionText(found, id)
	if not words then
		return
	end
	c.chosen = id
	write({ currentDraft = { taskId = found.id, text = words, at = NOW } })
end

function ACTIONS.lock()
	local c = class
	local found = core.findTask(c.lesson, c.live.taskId)
	local answer = c.chosen
	if not found or not answer then
		c.note = "Tap an answer first."
		return
	end
	busy = true
	render()
	local exists, name = net.request("GET", studentPath(c) .. "/displayName")
	local sent = false
	if exists and name == nil then
		busy = false
		removed(c)
		return
	end
	-- Only if the class is still on this question.
	if exists and current(c) and tostring(c.live.taskId) == tostring(found.id) then
		sent = net.request("PATCH", studentPath(c), {
			currentAnswer = answer,
			currentDraft = NULL,
			lastRunStatus = "submitted",
			lastRunAt = NOW,
			checkPassed = NULL,
		})
	end
	busy = false
	if not current(c) then
		return
	end
	if not sent then
		c.note = "That didn't send. Press Lock it in again."
		return
	end
	c.note = nil
	c.outbox.currentDraft = nil
	c.node.currentAnswer, c.node.lastRunStatus = answer, "submitted"
	render()
	-- One attempt for the session report. The tutor's page marks it.
	local log = "sessions/" .. c.sessionKey .. "/attemptLog/" .. c.uid .. "/" .. tostring(found.id)
	local listed, attempts = net.request("GET", log, nil, "&shallow=true")
	local count = 0
	if listed and type(attempts) == "table" then
		for _ in pairs(attempts) do
			count = count + 1
		end
	end
	net.request("POST", log, { submission = answer, attemptNumber = count + 1, retries = 0, loggedAt = NOW })
end

function ACTIONS.menu()
	overlay = overlay == nil and "menu" or nil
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
	net.request("PATCH", studentPath(c), { online = NULL })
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

panel = ui.create(widget, act)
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
