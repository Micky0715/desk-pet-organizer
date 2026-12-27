'use strict';
// Keep the previous unpacked build undisturbed if it is still running.
const {build}=require('../package.json');
module.exports='../'+build.directories.output+'/win-unpacked/resources/app.asar';
