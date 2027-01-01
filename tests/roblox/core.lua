local good, bad = 0, 0
local function eq(what, got, want)
	if got == want then
		good += 1
	else
		bad += 1
		print("FAIL " .. what .. ": got " .. tostring(got) .. ", want " .. tostring(want))
	end
end
for i, case in ipairs(DATA.cases) do
	eq("line case " .. i .. " " .. case[2].line, core.hasLine(DATA.sources[case[1]], case[2]), case[3])
end
for name, source in pairs(DATA.sources) do
	local line, look = core.typo(source)
	eq("no typo in " .. name, line and line .. look, nil)
end
for _, case in ipairs(POINTERS) do
	eq("pointer: " .. case[1], core.findLine(case[2], core.trimmedLines(case[3]), case[4]), case[5])
end
local line, look = core.typo(PLUGIN)
eq("no typo in the plugin itself", line and line .. look, nil)
-- cut the plugin's own lines: every one must be told somewhere, and nothing may hang
local fine = {
	"local a, b = 1, 'x' return a",
	"x = if a then b elseif c then d else e",
	"for i, v in pairs({1, 2, [3] = 4, five = 5; 6}) do print(i .. v) end",
	"a.b[1].c = -#t ^ 2 + (3 // 2) % 1",
	"a, b.c = b.c, a",
	"score += 1 name ..= 'x'",
	"for i = 1, 10 do if i == 2 then continue end print(i) end",
	"f{1}.x = 2 f'x':go()",
	"while true do task.wait() if x then break end end",
	"repeat local x = f() until x",
	"local s = `hi {name}`",
	"local t: number = 1",
	"type A = { x: number }",
	"local function f<T>(x: T): T return x end",
	"local x = [[ not a ) typo ]] --[==[ nor ( this ]==] print(x)",
	"workspace.Pad.Touched:Connect(function(...) local a = ... end)",
	"",
	"-- only words (",
	"local x = 0xFF + 1e5 + 1_000",
	"(f or g)(1)",
	"return",
	"do local x <const> = 1 end",
	"print('it\\'s')",
	"part.Transparency = .5",
	"if not a then elseif b then else end;",
	"local a = function() end",
	"x = a and b or not c",
	"print(('x'):rep(3))",
}
for _, source in ipairs(fine) do
	local at, say = core.typo(source)
	eq("fine: " .. source, at and at .. " " .. say, nil)
end
local wrong = {
	{ "print('hi'\nx = 1", 1, "missing bracket" },
	{ "print('hi)\nx = 1", 1, "missing bracket or quote" },
	{ 'local a = 1\nprint("hi)', 2, "missing bracket or quote" },
	{ "print('hi'))", 1, "extra bracket" },
	{ "humanoid.WalkSpeed 40", 1, "Check each" },
	{ "humanoid.WalkSpeed == 40", 1, "Check each" },
	{ "a = 1\nhumanoid.WalkSpeed =\nb = 2", 3, "Check each" },
	{ "for i = 1, 3\n print(i)\nend", 1, "missing do" },
	{ "if x\n print(i)\nend", 1, "missing then" },
	{ "if x = 1 then\nend", 1, "missing then" },
	{ "a = 1\nfor i = 1, 3 do\n print(i)\n", 2, "missing end after for" },
	{ "pad.Touched:Connect(function(hit)\n  x = 1\nend", 3, "missing bracket" },
	{ "pad.Touched:Connect(function(hit)\n  x = 1\n)", 3, "extra bracket" },
	{ "x = 1\nend", 2, "extra end" },
	{ "local function f(\n x = 1\nend", 2, "bracket" },
	{ "local t = {1, 2\nprint(t)", 1, "comma or bracket" },
	{ "Local x = 1", 1, "Check each" },
	{ "sign.Text = “GO!”", 1, "Check each" },
	{ "c = Color3.fromRGB(1, 2,)", 1, "extra bracket" },
	{ "x = 1 +", 1, "Check each" },
	{ "wait(1", 1, "bracket" },
	{ "a.b:c", 1, "bracket" },
}
for _, case in ipairs(wrong) do
	local at, say = core.typo(case[1])
	eq("line of: " .. case[1], at, case[2])
	eq("words of: " .. case[1] .. " -> " .. tostring(say), string.find(say or "", case[3], 1, true) ~= nil, true)
end

-- the checks
local size = { 4, 1, 2 }
local colour, anchored = { 255, 0.4, 0 }, false
local function thing(class, name, parent, source, props)
	return { class = class, name = name, parent = parent, source = source, get = function(p) return (props or {})[p] end }
end
local pad = thing("Part", "Pad", "Race", nil, { Size = size, Color = colour, Anchored = anchored, Material = "Neon", Position = { 0, 0.5, 9 } })
local script = thing("Script", "S", "Pad", DATA.sources.countdown)
local things = { pad, script }
local function P(more)
	local c = { kind = "property", class = "Part", name = "Pad", within = 0.05 }
	for k, v in pairs(more) do c[k] = v end
	return c
end
eq("same size", core.holds(P({ property = "Size", ["not"] = { { 4, 1, 2 } } }), things), false)
eq("new size", core.holds(P({ property = "Size", ["not"] = { { 9, 1, 2 } } }), things), true)
eq("either old size", core.holds(P({ property = "Size", ["not"] = { { 9, 1, 2 }, { 4, 1, 2 } } }), things), false)
eq("axis only", core.holds(P({ property = "Size", axis = 2, ["not"] = { { 9, 1, 2 } } }), things), false)
eq("at least", core.holds(P({ property = "Size", axis = 1, atLeast = 4 }), things), true)
eq("at least not", core.holds(P({ property = "Size", axis = 1, atLeast = 5 }), things), false)
eq("at most", core.holds(P({ property = "Size", axis = 1, atMost = 3 }), things), false)
eq("moved", core.holds(P({ property = "Position", within = 2, ["not"] = { { 0, 0.5, 0 } } }), things), true)
eq("not moved enough", core.holds(P({ property = "Position", within = 2, ["not"] = { { 0, 0.5, 8 } } }), things), false)
eq("red", core.holds(P({ property = "Color", within = 5, is = { 255, 0, 0 } }), things), true)
eq("false is a value", core.holds(P({ property = "Anchored", is = false }), things), true)
eq("anchored yet", core.holds(P({ property = "Anchored", is = true }), things), false)
eq("material", core.holds(P({ property = "Material", ["not"] = { "Plastic" } }), things), true)
eq("a property not allowed", core.holds(P({ property = "Parent", is = "x" }), things), false)
eq("made", core.holds({ kind = "object", class = "Part", more = 0 }, things), true)
eq("not new", core.holds({ kind = "object", class = "Part", more = 1 }, things), false)
eq("newer kind", core.holds({ kind = "played" }, things), true)
eq("cannot check", core.canCheck({ checks = { { kind = "played" } } }), false)
eq("can check", core.canCheck({ checks = { { kind = "object" } } }), true)
eq("no checks", core.canCheck({}), false)

local loop = { kind = "line", name = "S", line = "for count = 3, 1, -1 do", hint = "three numbers" }
local go = { kind = "line", name = "S", line = 'sign.Text = "<any>"', after = "for count = 3, 1, -1 do", hint = "under `end`" }
eq("pass", core.check({ loop, go }, things).passed, true)
eq("no hint on a pass", core.check({ loop, go }, things).hint, nil)
script.source = DATA.sources.inLoop
eq("first failed hint", core.check({ loop, go }, things).hint, "under `end`")
eq("hint words", core.hintWords("under `end` <b>"), "under <c>end</c> &lt;b&gt;")
local seen = core.sight({ loop }, things)
script.source = "print('hi'"
eq("typo first", core.check({ loop, go }, things).hint, "Line 1 has a typo. Look for a missing bracket or quote.")
eq("typo", core.check({ loop }, things).typo, true)
eq("sight changes", core.sight({ loop }, things) == seen, false)
eq("a part check is not held up", core.check({ { kind = "object", class = "Part", more = 0 } }, things).passed, true)
eq("no hint written", core.check({ { kind = "object", class = "X", more = 0 } }, things).hint, "Not quite, try again!")

-- files
local files, names = core.files({ { name = "Pad › a.b/c", source = "x" }, { name = "Pad › a.b/c", source = string.rep("é", 30000) } })
eq("key", files["Pad › a__dot__b-c"], "x")
eq("name", names[2], "Pad › a.b-c (2)")
eq("cut", #files["Pad › a__dot__b-c (2)"] < 41000, true)
eq("none", (core.files({})), nil)
eq("no name", (core.files({ { name = "", source = "x" } }))["script"], "x")
local many = {}
for i = 1, 40 do many[i] = { name = "s" .. i, source = string.rep("x", 19000) } end
local all, count, total = core.files(many), 0, 0
for _, words in pairs(all) do count += 1 total += #words end
eq("count cap", count, 12)
eq("total cap", total < 61000, true)
print(good .. " good, " .. bad .. " bad")
