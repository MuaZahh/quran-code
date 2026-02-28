#!/bin/bash
# Called by Claude Code's UserPromptSubmit hook
# Sends a signal to the Quran Code server to open the modal
curl -s -X POST http://localhost:3031/open > /dev/null 2>&1
exit 0
