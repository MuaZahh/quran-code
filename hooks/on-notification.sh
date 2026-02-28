#!/bin/bash
# Called by Claude Code's Notification hook (permission_prompt)
# Sends a signal to the Quran Code server to show a permission alert
curl -s -X POST http://localhost:3031/notify > /dev/null 2>&1
exit 0
