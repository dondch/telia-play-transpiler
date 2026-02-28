// transpile-local.js
// Transpiles JavaScript files that you've already downloaded from your TV

const fs = require('fs');
const path = require('path');
const { transformSync } = require('@babel/core');

const INPUT_DIR = './original-files';
const OUTPUT_DIR = './transpiled';

console.log('='.repeat(60));
console.log('Telia Play Local File Transpiler - webOS 6');
console.log('='.repeat(60));
console.log('');

// Check if input directory exists
if (!fs.existsSync(INPUT_DIR)) {
    console.error('ERROR: Input directory does not exist!');
    console.error('');
    console.error('Please create a folder called "original-files" and put your');
    console.error('downloaded JavaScript files there:');
    console.error('');
    console.error('  original-files/');
    console.error('  ├── app.js');
    console.error('  ├── common.cc13fb05.js');
    console.error('  └── main.92464a59.js');
    console.error('');
    process.exit(1);
}

// Create output directory
if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR);
    console.log('Created output directory:', OUTPUT_DIR);
}

// Get all .js files from input directory
const files = fs.readdirSync(INPUT_DIR).filter(f => f.endsWith('.js'));

if (files.length === 0) {
    console.error('ERROR: No .js files found in', INPUT_DIR);
    console.error('');
    console.error('Please add your downloaded files to the original-files folder.');
    console.error('');
    process.exit(1);
}

console.log('Found', files.length, 'file(s) to transpile:');
files.forEach(f => console.log('  -', f));
console.log('');

let successCount = 0;
let failCount = 0;

files.forEach(filename => {
    console.log('Processing:', filename);
    
    try {
        // Read the file
        const inputPath = path.join(INPUT_DIR, filename);
        const code = fs.readFileSync(inputPath, 'utf8');
        console.log('  Read:', code.length, 'bytes');
        
        // Check if it's actually JavaScript (not an HTML error page)
        if (code.trim().startsWith('<!DOCTYPE') || code.trim().startsWith('<html')) {
            console.error('  ✗ ERROR: This is an HTML file, not JavaScript!');
            console.error('    This usually means the file was not downloaded correctly.');
            console.error('    You must download from the TV browser, not your computer.');
            console.error('');
            failCount++;
            return;
        }
        
        // Transpile with Babel
        console.log('  Transpiling...');
        const result = transformSync(code, {
            filename: filename,
            presets: [
                ['@babel/preset-env', {
                    targets: {
                        chrome: '53'  // webOS 6 uses Chrome 53
                    },
                    loose: true,
                    modules: false
                }]
            ],
            compact: false,
            comments: false
        });
        
        // Post-process: Make helper variable names unique
        let transpiledCode = result.code;
        
        const filePrefix = filename.replace(/[^a-zA-Z0-9]/g, '_').replace(/_js$/, '');
        console.log('  Making helper variables unique with prefix:', filePrefix);
        
        // Find ALL _excluded variants (they might be in destructuring, not declarations)
        // Pattern: _excluded followed by optional digits
        const allExcludedVars = new Set();
        const excludedRegex = /\b(_excluded\d*)\b/g;
        let match;
        
        while ((match = excludedRegex.exec(transpiledCode)) !== null) {
            allExcludedVars.add(match[1]);
        }
        
        if (allExcludedVars.size > 0) {
            console.log('  Found', allExcludedVars.size, '_excluded variants');
            
            // Sort them so we rename in a consistent order
            const sortedVars = Array.from(allExcludedVars).sort(function(a, b) {
                // Extract numbers for proper sorting
                const numA = parseInt(a.replace('_excluded', '') || '0');
                const numB = parseInt(b.replace('_excluded', '') || '0');
                return numA - numB;
            });
            
            let totalOccurrences = 0;
            
            // Rename each variant
            sortedVars.forEach(function(varName) {
                const newName = varName + '_' + filePrefix;
                const replaceRegex = new RegExp('\\b' + varName + '\\b', 'g');
                
                const matches = (transpiledCode.match(replaceRegex) || []).length;
                transpiledCode = transpiledCode.replace(replaceRegex, newName);
                totalOccurrences += matches;
                
                console.log('    ' + varName + ' → ' + newName + ' (' + matches + ' times)');
            });
            
            console.log('  Renamed', sortedVars.length, 'variables,', totalOccurrences, 'total occurrences');
        } else {
            console.log('  No _excluded variables found');
        }
        
        // Also handle other common Babel helpers
        const otherHelpers = [
            '_objectWithoutProperties',
            '_defineProperty',
            '_extends',
            '_typeof',
            '_slicedToArray',
            '_toConsumableArray'
        ];
        
        let otherHelpersRenamed = 0;
        
        otherHelpers.forEach(function(helperBase) {
            const helperRegex = new RegExp('\\b(' + helperBase + '\\d*)\\b', 'g');
            const foundHelpers = new Set();
            let match;
            
            while ((match = helperRegex.exec(transpiledCode)) !== null) {
                foundHelpers.add(match[1]);
            }
            
            foundHelpers.forEach(function(helperName) {
                const newName = helperName + '_' + filePrefix;
                const replaceRegex = new RegExp('\\b' + helperName + '\\b', 'g');
                
                const before = transpiledCode.length;
                transpiledCode = transpiledCode.replace(replaceRegex, newName);
                const after = transpiledCode.length;
                
                if (before !== after) {
                    otherHelpersRenamed++;
                }
            });
        });
        
        if (otherHelpersRenamed > 0) {
            console.log('  Also renamed', otherHelpersRenamed, 'other helper variables');
        }
        
        // Additional cleanup: Remove/stub Vitest test framework code
        // Telia accidentally included it in their production build
        if (transpiledCode.includes('Vitest failed to access') || transpiledCode.includes('vitest-dev')) {
            console.log('  Patching Vitest test framework code...');
            
            let vitestPatches = 0;
            
            // Find and replace the specific error function
            const vitestErrorPattern = /function\s+\$y\s*\([^)]*\)\s*\{[^}]*throw\s+new\s+Error\("Vitest failed to access[^}]+\}/g;
            if (vitestErrorPattern.test(transpiledCode)) {
                transpiledCode = transpiledCode.replace(
                    vitestErrorPattern,
                    'function $y(){console.warn("[PATCH] Vitest stub");return {}}'
                );
                vitestPatches++;
                console.log('    Patched $y function');
            }
            
            // Replace ANY throw new Error containing "Vitest" 
            const vitestThrows = /throw\s+new\s+Error\(\s*"Vitest[^)]+\)/g;
            const throwMatches = (transpiledCode.match(vitestThrows) || []).length;
            if (throwMatches > 0) {
                transpiledCode = transpiledCode.replace(
                    vitestThrows,
                    'console.warn("[PATCH] Vitest error suppressed")'
                );
                vitestPatches += throwMatches;
                console.log('    Suppressed', throwMatches, 'Vitest error throws');
            }
            
            // Stub the getState function that's being called
            const getStatePattern = /function\s+getState\s*\([^)]*\)\s*\{[^}]*\$y\([^}]+\}/g;
            if (getStatePattern.test(transpiledCode)) {
                transpiledCode = transpiledCode.replace(
                    getStatePattern,
                    'function getState(){return {config:{},filepath:"",testPath:""}}'
                );
                vitestPatches++;
                console.log('    Stubbed getState function');
            }
            
            // Replace testPath getter that throws
            const testPathPattern = /get\s+testPath\s*\(\s*\)\s*\{[^}]*\$y\([^}]+\}/g;
            if (testPathPattern.test(transpiledCode)) {
                transpiledCode = transpiledCode.replace(
                    testPathPattern,
                    'get testPath(){return ""}'
                );
                vitestPatches++;
                console.log('    Stubbed testPath getter');
            }
            
            console.log('  Applied', vitestPatches, 'Vitest patches');
        }
        
        // Write output
        const outputPath = path.join(OUTPUT_DIR, filename);
        fs.writeFileSync(outputPath, transpiledCode, 'utf8');
        
        console.log('  ✓ Success!');
        console.log('    Input:  ', code.length, 'bytes');
        console.log('    Output: ', transpiledCode.length, 'bytes');
        console.log('    Saved to:', outputPath);
        console.log('');
        
        successCount++;
        
    } catch (error) {
        console.error('  ✗ FAILED:', error.message);
        console.error('');
        failCount++;
    }
});

console.log('='.repeat(60));
console.log('SUMMARY');
console.log('='.repeat(60));
console.log('Total files:  ', files.length);
console.log('Successful:   ', successCount);
console.log('Failed:       ', failCount);
console.log('');

if (successCount > 0) {
    console.log('✓ Transpiled files are in:', OUTPUT_DIR);
    console.log('');
    console.log('Next steps:');
    console.log('1. Copy files from', OUTPUT_DIR, 'to your loader app:');
    console.log('   your-loader-app/js/transpiled/');
    console.log('');
    console.log('2. Use the updated index.html and loader.js');
    console.log('');
    console.log('3. Deploy to your webOS 6 TV');
    console.log('');
}

if (failCount > 0) {
    console.error('✗ Some files failed to transpile.');
    console.error('');
    console.error('Common issues:');
    console.error('- File is HTML error page (download from TV browser)');
    console.error('- File is corrupted');
    console.error('- File contains syntax Babel cannot parse');
    console.error('');
}

console.log('='.repeat(60));
