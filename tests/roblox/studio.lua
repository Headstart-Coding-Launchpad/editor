-- A pretend Roblox Studio and a pretend class server, just enough to drive the plugin's own code.
local clock = 0
local realOs = os
local queue = {}
os = { time = function() return 1000 + math.floor(clock) end, clock = function() return clock end, date = realOs.date }
task = {}
function task.spawn(f, ...)
	local co = type(f) == "thread" and f or coroutine.create(f)
	local ok, err = coroutine.resume(co, ...)
	if not ok then print("ERROR in a task: " .. tostring(err) .. "\n" .. debug.traceback(co)) ERRORS = (ERRORS or 0) + 1 end
	return co
end
function task.wait(s) table.insert(queue, { at = clock + (s or 0.03), co = coroutine.running() }) return coroutine.yield() end
function task.delay(s, f, ...) local a = { ... } table.insert(queue, { at = clock + s, co = coroutine.create(function() f(unpack(a)) end) }) end
task.defer = task.spawn
function task.cancel() end
function RUN(seconds)
	local stop = clock + seconds
	while true do
		local best
		for i, e in ipairs(queue) do if e.at <= stop and (not best or e.at < queue[best].at) then best = i end end
		if not best then break end
		local e = table.remove(queue, best)
		clock = math.max(clock, e.at)
		task.spawn(e.co)
	end
	clock = stop
end
warn = function(...) print("WARN", ...) ERRORS = (ERRORS or 0) + 1 end

local realTypeof = typeof
local function value(kind, fields) return setmetatable(fields or {}, { __kind = kind, __eq = function(a, b)
	for k, v in pairs(a) do if b[k] ~= v then return false end end return true end }) end
typeof = function(v) local m = type(v) == "table" and getmetatable(v) return m and m.__kind or realTypeof(v) end
Vector3 = { new = function(x, y, z) return value("Vector3", { X = x or 0, Y = y or 0, Z = z or 0 }) end }
Vector2 = { new = function(x, y) return value("Vector2", { X = x or 0, Y = y or 0 }) end }
Color3 = { fromRGB = function(r, g, b) return value("Color3", { R = r / 255, G = g / 255, B = b / 255 }) end, new = function(r, g, b) return value("Color3", { R = r, G = g, B = b }) end }
Color3.fromHex = function() return Color3.new(0, 0, 0) end
UDim = { new = function(s, o) return value("UDim", { Scale = s, Offset = o }) end }
UDim2 = { new = function(a, b, c, d) return value("UDim2", { X = UDim.new(a or 0, b or 0), Y = UDim.new(c or 0, d or 0) }) end }
UDim2.fromScale = function(a, b) return UDim2.new(a, 0, b, 0) end
UDim2.fromOffset = function(a, b) return UDim2.new(0, a, 0, b) end
CFrame = { new = function() return value("CFrame", {}) end }
Font = { new = function() return value("Font", {}) end, fromEnum = function() return value("Font", {}) end, fromName = function() return value("Font", {}) end }
TweenInfo = { new = function() return {} end }
DockWidgetPluginGuiInfo = { new = function() return {} end }
Rect = { new = function() return {} end }
ColorSequence = { new = function() return {} end }
NumberSequence = { new = function() return {} end }
Enum = setmetatable({}, { __index = function(t, name)
	local e = setmetatable({}, { __index = function(s, item) local v = value("EnumItem", { Name = item, Value = 0 }) rawset(s, item, v) return v end })
	rawset(t, name, e) return e end })

local function signal()
	local s = { handlers = {} }
	function s:Connect(f) table.insert(self.handlers, f) return { Disconnect = function() for i, h in ipairs(self.handlers) do if h == f then table.remove(self.handlers, i) end end end } end
	function s:Fire(...) for _, f in ipairs(table.clone(self.handlers)) do task.spawn(f, ...) end end
	return s
end
local LUA = { Script = true, LocalScript = true, ModuleScript = true }
local methods = {}
function methods:FindFirstChild(name) for _, c in ipairs(self.__children) do if c.Name == name then return c end end end
function methods:GetChildren() return table.clone(self.__children) end
function methods:GetDescendants() local out = {} for _, c in ipairs(self.__children) do table.insert(out, c) for _, d in ipairs(c:GetDescendants()) do table.insert(out, d) end end return out end
function methods:IsA(class) return self.ClassName == class or (class == "LuaSourceContainer" and LUA[self.ClassName] == true) end
function methods:ClearAllChildren() for _, c in ipairs(table.clone(self.__children)) do c.Parent = nil end end
function methods:Destroy() self.Parent = nil end
function methods:SetAttribute(k, v) self.__attributes[k] = v end
function methods:GetAttribute(k) return self.__attributes[k] end
function methods:GetPropertyChangedSignal(name) self.__changed[name] = self.__changed[name] or signal() return self.__changed[name] end
function methods:IsFocused() return false end
function methods:CaptureFocus() end
function methods:ReleaseFocus() end
Instance = { new = function(class)
	local store = { ClassName = class, Name = class, __children = {}, __attributes = {}, __changed = {}, AbsoluteSize = Vector2.new(320, 600), AbsoluteContentSize = Vector2.new(300, 100), CanvasPosition = Vector2.new(), TextBounds = Vector2.new(50, 20), Text = "", Size = 0 }
	local self = {}
	return setmetatable(self, { __kind = "Instance", __index = function(_, k)
		local v = store[k]
		if v ~= nil then return v end
		if methods[k] then return methods[k] end
		if k == "Activated" or k == "FocusLost" or k == "Focused" or k == "MouseEnter" or k == "MouseLeave" or k == "InputBegan" or k == "InputEnded" or k == "MouseButton1Click" or k == "AncestryChanged" or k == "Destroying" then store[k] = signal() return store[k] end
		return nil
	end, __newindex = function(_, k, v)
		if k == "Parent" then
			if store.Parent then local sibs = store.Parent.__children for i, c in ipairs(sibs) do if rawequal(c, self) then table.remove(sibs, i) break end end end
			if v then table.insert(v.__children, self) end
		end
		store[k] = v
		if store.__changed[k] then store.__changed[k]:Fire() end
	end })
end }

-- JSON as handles to copies: the plugin only ever passes the text on.
local function copy(v) if type(v) ~= "table" then return v end local o = {} for k, x in pairs(v) do o[k] = copy(x) end return o end
local texts, count, serial = {}, 0, 0
local function plain(v) -- a stable text, for the panel's "has the view changed"
	if type(v) ~= "table" then return tostring(v) end
	local keys = {} for k in pairs(v) do table.insert(keys, tostring(k)) end table.sort(keys)
	local out = {} for _, k in ipairs(keys) do table.insert(out, k .. "=" .. plain(v[k] == nil and v[tonumber(k)] or v[k])) end
	return "{" .. table.concat(out, ",") .. "}"
end
DB = {}
LOG = {} -- every write
OFFLINE = false
STREAMS = {}
local function walk(path) local parts = {} for p in string.gmatch(path, "[^/]+") do table.insert(parts, p) end return parts end
function GET(path) local at = DB for _, p in ipairs(walk(path)) do if type(at) ~= "table" then return nil end at = at[p] end return at end
local function clean(v)
	if type(v) == "string" and string.match(v, "^lp%-null%-") then return nil end
	if type(v) ~= "table" then return v end
	if v[".sv"] then return os.time() * 1000 end
	local o, any = {}, false
	for k, x in pairs(v) do local c = clean(x) if c ~= nil then o[k] = c any = true end end
	return any and o or nil
end
function SET(path, v)
	local parts = walk(path) local at = DB
	for i = 1, #parts - 1 do if type(at[parts[i]]) ~= "table" then at[parts[i]] = {} end at = at[parts[i]] end
	for _, bad in ipairs({ "%.", "#", "%$", "%[", "%]" }) do assert(not string.find(parts[#parts], bad), "bad key " .. parts[#parts]) end
	at[parts[#parts]] = clean(v)
end
local http = {}
function http:GenerateGUID() serial = serial + 1 return "guid" .. serial end
function http:JSONEncode(v) count = count + 1 local t = plain(v) texts[t] = copy(v) return t end
function http:JSONDecode(t) if t == "null" then return nil end return copy(texts[t]) end
function http:UrlEncode(s) return (string.gsub(s, "/", "%%2F")) end
function http:CreateWebStreamClient() local c = { Opened = signal(), MessageReceived = signal(), Error = signal(), Closed = signal(), Close = function() end } table.insert(STREAMS, c) return c end
function http:RequestAsync(o)
	task.wait(0.05)
	if OFFLINE then error("no internet") end
	if string.find(o.Url, "googleapis", 1, true) then return { Success = true, StatusCode = 200, Body = http:JSONEncode({ idToken = "t", localId = "kid", refreshToken = "r", expiresIn = "3600", id_token = "t", user_id = "kid", refresh_token = "r", expires_in = "3600" }) } end
	local path = string.match(o.Url, "^https://[^/]+/(.-)%.json")
	if o.Method == "GET" then local v = GET(path) return { Success = true, StatusCode = 200, Body = v == nil and "null" or http:JSONEncode(v) } end
	-- `encode` swaps the null words in the text; here the words themselves mean null.
	local key = nil for t, v in pairs(texts) do if string.gsub(t, "x^", "") == o.Body then key = v end end
	local body = texts[o.Body] or key
	if not body then error("no body for " .. o.Body) end
	table.insert(LOG, { path = path, body = copy(body), at = clock })
	for k, v in pairs(body) do SET(path .. "/" .. k, v) end
	return { Success = true, StatusCode = 200, Body = http:JSONEncode({ ok = true }) }
end
workspace = Instance.new("Workspace")
local services = { HttpService = http, Workspace = workspace,
	RunService = { IsEdit = function() return true end, IsRunning = function() return false end, IsStudio = function() return true end, IsRunMode = function() return false end },
	StudioTestService = { EditModeActive = true },
	StudioService = { ActiveScript = nil },
	ScriptEditorService = { GetEditorSource = function(_, s) return s.Draft or s.Source end,
		OpenScriptDocumentAsync = function(_, s) task.wait(0.1) if NO_OPEN then error("not allowed") end OPENED = s return true end,
		FindScriptDocument = function(_, s) return {
			GetLine = function(_, line) return string.split(s.Draft or s.Source, "\n")[line] end,
			RequestSetSelectionAsync = function(_, ...) CURSOR = table.concat({ ... }, ",") return true end } end },
	TweenService = { Create = function() return { Play = function() end, Cancel = function() end, Completed = signal() } end },
	TextService = { GetTextSize = function() return Vector2.new(100, 20) end },
	ChangeHistoryService = { TryBeginRecording = function() return "r" end, FinishRecording = function() end } }
STUDIO = services.StudioService
game = { GetService = function(_, name) if not services[name] then services[name] = Instance.new(name) end return services[name] end }
local settings = {}
WIDGET = Instance.new("DockWidget") WIDGET.Enabled = true
plugin = { Unloading = signal(), GetSetting = function(_, k) return settings[k] end, SetSetting = function(_, k, v) settings[k] = copy(v) end,
	CreateToolbar = function() return { CreateButton = function() return { Click = signal(), SetActive = function() end } end } end,
	CreateDockWidgetPluginGuiAsync = function() return WIDGET end, CreateDockWidgetPluginGui = function() return WIDGET end }

-- What is on the panel, as words; and pressing what says so.
function SCREEN() local out = {} for _, i in ipairs(WIDGET:GetDescendants()) do if type(i.Text) == "string" and i.Text ~= "" then table.insert(out, i.Text) end end return table.concat(out, " | ") end
function PRESS(words) for _, i in ipairs(WIDGET:GetDescendants()) do if i.ClassName == "TextButton" and string.find(i.Text, words, 1, true) then i.Activated:Fire() return true end end print("NO BUTTON " .. words .. " in: " .. SCREEN()) ERRORS = (ERRORS or 0) + 1 end
TEXTS = function(v) return http:JSONEncode(v) end
