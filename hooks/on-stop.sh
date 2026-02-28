#!/bin/bash
# Called by Claude Code's Stop hook
# Sends a signal to the Quran Code server to close the modal
curl -s -X POST http://localhost:3031/close > /dev/null 2>&1
exit 0
