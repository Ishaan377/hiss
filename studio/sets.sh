#!/bin/bash
# studio/sets.sh <television|knob|organ|swing> <out> [option=value ...]   Prints only what matters.
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P studio/sets.py -- "$@" 2>&1 | grep -E "Traceback|Error|error:|WHERE|line [0-9]" | grep -v HIPEW
