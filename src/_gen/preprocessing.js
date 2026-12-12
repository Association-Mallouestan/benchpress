export default async function (eleventyConfig) {
    console.debug(`> Starting registering preprocessors (env: ${process.env.ELEVENTY_RUN_MODE})`)


    eleventyConfig.addPreprocessor("drafts", "*", (data, content) => {
        if (data.draft) {
            if(["serve","watch","dev"].includes(process.env.ELEVENTY_RUN_MODE))
                console.log(data.title, `is being discard as draft`);
                return false; 
        }
    });
    console.debug("  * Added a draft preprocessor")
}