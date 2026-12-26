#!/bin/bash
# studio/shoot.sh <fridge|door|window> <out> [option=value ...]   Prints only what matters.
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P studio/kitchen.py -- "$@" 2>&1 | grep -E "Traceback|Error|error:|RECT|line [0-9]|memory" | grep -v HIPEW
