#!/bin/bash
# studio/world.sh <out folder> [option=value ...]   Prints only what matters.
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P studio/world.py -- "$@" 2>&1 | grep -E "Traceback|Error|error:|DONE|line [0-9]|memory" | grep -v HIPEW
