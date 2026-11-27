// rollup.config.js
import typescript from '@rollup/plugin-typescript'
import { nodeResolve } from '@rollup/plugin-node-resolve';
import css from "rollup-plugin-import-css";
import { importAsString } from 'rollup-plugin-string-import';
import json from '@rollup/plugin-json';
import serve from 'rollup-plugin-serve'


export default {
    input: 'src/index.ts',
    output: [
        {
            file : './assets/js/tunepad-interactives.min.js',
            format : 'iife',
            name : 'TunePadInteractives',
            sourcemap : true
        }
    ],
    plugins: [
        nodeResolve({ extensions: ['.js', '.ts', '.jsx', '.json'] }),
        css(),
        typescript({ sourceMap: true }),
        json(),
        importAsString({ include: ['**/*.py', '**/*.module.html', '**/*.svg' ] }),
        serve()
    ]
};
