
const vscode = require('vscode');
const path = require('path');
const { exec } = require('child_process');
const fs = require('fs');

let isEnabled = true;
let extensionContext;
let vbsScriptPath = null; // pre-built once on activation for Windows

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    try {
        console.log('Faah Sound Error extension is now active!');
        extensionContext = context;

        const config = vscode.workspace.getConfiguration('faahSoundError');
        isEnabled = config.get('enabled', true);

        // Pre-build VBS script on Windows so there's zero file I/O on each sound play
        if (process.platform === 'win32') {
            prepareWindowsScript();
        }

        // Stable API - detect when a command finishes with non-zero exit code (VS Code 1.93+)
        if (vscode.window.onDidEndTerminalShellExecution) {
            console.log('Using stable onDidEndTerminalShellExecution API');
            context.subscriptions.push(
                vscode.window.onDidEndTerminalShellExecution(e => {
                    if (!isEnabled) return;
                    if (e.exitCode !== undefined && e.exitCode !== 0) {
                        console.log('Command failed with exit code:', e.exitCode);
                        playFaahSound();
                    }
                })
            );
        } else {
            vscode.window.showWarningMessage('Faah Sound: Terminal monitoring API not available. Please update VS Code to 1.93+.');
        }

        // Register commands
        context.subscriptions.push(
            vscode.commands.registerCommand('faahSoundError.toggle', () => {
                isEnabled = !isEnabled;
                vscode.workspace.getConfiguration('faahSoundError')
                    .update('enabled', isEnabled, vscode.ConfigurationTarget.Global);
                vscode.window.showInformationMessage(
                    `Faah sound ${isEnabled ? 'enabled' : 'disabled'}`
                );
            })
        );

        context.subscriptions.push(
            vscode.commands.registerCommand('faahSoundError.testSound', () => {
                playFaahSound();
                vscode.window.showInformationMessage('Playing faah sound...');
            })
        );

        // Listen for configuration changes
        context.subscriptions.push(
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration('faahSoundError.enabled')) {
                    isEnabled = vscode.workspace.getConfiguration('faahSoundError').get('enabled', true);
                }
            })
        );

        console.log('Activation complete!');
    } catch (error) {
        console.error('Error activating extension:', error);
        vscode.window.showErrorMessage('Faah Sound Error failed to activate: ' + error.message);
    }
}

function prepareWindowsScript() {
    try {
        const soundPath = path.join(extensionContext.extensionPath, 'sounds', 'faah.wav');
        const escapedPath = soundPath.replace(/\\/g, '\\\\');

        // WMPlayer COM object via VBS — faster than spawning PowerShell every time
        const vbsContent = [
            'Set oPlayer = CreateObject("WMPlayer.OCX")',
            `oPlayer.URL = "${escapedPath}"`,
            'oPlayer.settings.volume = 80',
            'oPlayer.controls.play',
            'WScript.Sleep 3000',
            'Set oPlayer = Nothing'
        ].join('\r\n');

        vbsScriptPath = path.join(extensionContext.extensionPath, 'sounds', 'play_sound.vbs');
        fs.writeFileSync(vbsScriptPath, vbsContent);
        console.log('Windows VBS script prepared at:', vbsScriptPath);
    } catch (error) {
        console.error('Failed to prepare Windows VBS script:', error);
    }
}

function playFaahSound() {
    try {
        const config = vscode.workspace.getConfiguration('faahSoundError');
        const volume = config.get('volume', 0.5);

        if (process.platform === 'linux') {
            const soundPath = path.join(extensionContext.extensionPath, 'sounds', 'faah.mp3');
            if (!fs.existsSync(soundPath)) { vscode.window.showWarningMessage('Faah sound file not found: ' + soundPath); return; }
            exec(`ffplay -nodisp -autoexit -volume ${Math.round(volume * 100)} "${soundPath}" 2>/dev/null || paplay "${soundPath}" 2>/dev/null || aplay "${soundPath}" 2>/dev/null`);

        } else if (process.platform === 'darwin') {
            const soundPath = path.join(extensionContext.extensionPath, 'sounds', 'faah.mp3');
            if (!fs.existsSync(soundPath)) { vscode.window.showWarningMessage('Faah sound file not found: ' + soundPath); return; }
            exec(`afplay "${soundPath}" -v ${volume}`);

        } else if (process.platform === 'win32') {
            if (!vbsScriptPath || !fs.existsSync(vbsScriptPath)) {
                prepareWindowsScript(); // rebuild if missing
            }
            // wscript runs silently with no console window — much faster than PowerShell
            exec(`wscript //nologo "${vbsScriptPath}"`);
        }
    } catch (error) {
        console.error('Error playing sound:', error);
    }
}

function deactivate() {
    // Clean up VBS script on deactivation
    if (vbsScriptPath && fs.existsSync(vbsScriptPath)) {
        try { fs.unlinkSync(vbsScriptPath); } catch (_) {}
    }
    console.log('Faah Sound Error extension deactivated');
}

module.exports = { activate, deactivate };

// Add icon for extension (VS Code expects icon.png in root or package.json)
// Make sure to add "icon": "icon.png" in your package.json for logo support
