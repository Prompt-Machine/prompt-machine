We are building an AI prompt engineering application that will allow a website administrator to engineer extremely detailed prompts with the help of AI, which will create a front end app which will present the users with specific questions using fields, text boxes, radio button, check boxes etc., that the end user will then interact with the AI generated questions using personal data. This is then treated as a highly detailed prompt, which will then be sent to an AI LLM API, which will return a response specific to the user. The creation of the prompt will make heavy use of interactive AI. I picture the admin side prompt building application to have the following flow

AI askes hi admin, what sort of expert will I be today, and what the purpose of the prompt we will build.
(The AI will always assume the goal is to generate a front end app which will guide the end user through the process of producing a highly customised prompt)

"In this example the admin wants to build a front end app which specialises in writing stories." So the admin will respond as follows

Today I would like you to become an expert story writer who wants to provide the app users with several options that will produce a specific and personalised AI prompt to create their story.
The AI would then present the admin with several options it feels would provide some great personalised output. I picture that the AI will offer some great ideas to present to the front side client. The data users input will be added to the AI prompt which will be used to trigger the AI LLM to return its response. In this case a story based on the end users answers to the questions created by the Admin with the help of the AI.

To clarify the admin prompt creation flow.

1. Admin creates new tool, using an admin level AI tool. Either Prompt Engineer, or app creation.
2. The AI askes the admin if it should be an app creator, or a prompt engineer.
3. in the case of admin choosing a prompt engineer, the AI then askes admin what type of expert it will be while engineering the prompt.
4. Admin answers, (example) you are an extremely experienced story writer. Then hits submit.
5. AI askes admin if it should create the tool to produce random stories, or if it should provide recommendations on field types to present to the end user to allow them to customise the prompt to produce content inline with their requirements.
6. In the event the admin chooses to provide a custom prompt that allows end users to customise the tool, to create a story using their choices.
7. The AI creates a set of fields that it recommend to the admin to use in the creation of the tool.
8. The admin choses from the options provided by the AI. The admin has the option to ask the AI to recommend more fields, or is able to create their own custom fields.
9. The AI chooses the name, description, and subdomain slug, and offers the admin the opportunity to change the.
10. The admin once satisfied, now saves the tool, and has the option to either publish the tool to the public, or save the tool for later deployment. Once deployed the new tool is available to use at the chosen subdomain.
11. When deployment is chosen, the tool is published to the internet.
12. The public user can now access the tools page via it's subdomain, and will be faced with the questions the AI has chosen at relevant to it's custom output.
13. Or the user chooses to ask the AI to have full creative control.
14. The AI will then show a status bar as it creates the custom prompt by the user/client.
15. If the admin choses to create an APP, the AI will ask you what type of AP you want, then offer admin a series of options which it will use to produce the too.
16. All apps and prompts will be available to the general public, unless otherwise specified. The prompt tools as-well as the APP's can be public, disabled. All prompts, and APP's will allow the admin to set permissions on the tools. Those will be public, private / free, or part of a package which end users can purchase.
17. By default all prompts, and tools will have public availability.
18. if app is private, users will need to purchase access to a product which will govern their rights to the tools and aps.
19. Output from the AI will be stored in the database, and any relevant files and output it's created will be stored on the server inside the file system and database. Paying customers will have the option to privately save the output to their profile, or make it available to the public. Anonymous user output will be saved within the tools file system, and inside the tools database tables. The admin can decide if they want to post the previous users output in a directory type page for the public to access.

Since version 3 of our prompt creator is pretty much working, we should remove the two previous versions from the control panel, and rename our current tool to Prompt Engineer v.3
We will then create two more tools from scratch. The first will be a much more intuitive, and thought out Prompt Engineer v.4, which better conforms to the workflow I just outlined.

The second will be a whole new tool which is focused on building basic single page applications. It will be called Application Engineer v.1, however we will not implement the App engineer until the next version of the software.

Must haves for Prompt Engineer v.4

Proper versioning and version updates when patched, or improved.

All projects need the following.
Create New

Proper Editing that will re-create the published tool
Disable / Enable
Automatically track and display which version of the Prompt Engineer was used to create the tool.
Option to upgrade tool with newest version of the Prompt Engineer



I recommend a different flow where when choosing to modify or edit fields in step one, it shows a list of all the fields it has first recommended with check boxes to choose what you want to keep. It would offer to come up with more ideas, and present that as a check list. We would accept the check list, and it would create those fields. If agreeing to the first set of field options, it would also load the check list and ask you to agree. It would then load step two where you could add custom fields, edit, delete, or reorder. Step three shows us what the prompt tool will look like. It will use the AI to create the Title, Description, and recommended subdomain, but allow modification. We are then asked to save the draft or to save and deploy. Upon deployment, the AI will create the user facing page with all proper seo writing to ensure it meets the standards of all modern search engines.

