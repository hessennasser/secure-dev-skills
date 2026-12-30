# Doors

Every way into a system, for any stack. Use two methods and compare the counts: the framework's own list, and a search of the code. A difference is a door one of them missed.

## Routes

Most frameworks can print their routes. These commands load the project's code, so run them in the lab with a throwaway database: starting an app can create or change files. Check the exact form for the installed version.

| Framework | Its own list |
|---|---|
| Laravel | `php artisan route:list` |
| Symfony | `php bin/console debug:router` |
| Rails | `bin/rails routes` |
| Django | Walk `get_resolver().url_patterns` in `manage.py shell` |
| Flask | `flask routes` |
| FastAPI | `app.routes`, or the OpenAPI file; hidden routes are only in the first |
| Spring Boot | The `mappings` actuator endpoint, in the lab only |
| ASP.NET Core | Endpoints from `EndpointDataSource` |
| Phoenix | `mix phx.routes` |
| NestJS, Next.js | `node "${CLAUDE_SKILL_DIR}/scripts/list-doors.mjs" <src folder>`, which runs nothing from the project |
| WordPress | Search for `register_rest_route`, `wp_ajax_`, `wp_ajax_nopriv_`, `admin_post_`, `add_shortcode` |
| Go, Express and other routers in code | Print the router's routes in a test, or search for its registration calls |
| Supabase, Firebase | Every table, bucket and function that the public key can reach, with its access rule |

`${CLAUDE_SKILL_DIR}` is the folder of this skill. Run the NestJS script on the whole backend: global guards live in other modules.

## Doors that no route list shows

GraphQL fields and mutations, gRPC methods, sockets and their messages, queue jobs, timers and loops, webhooks received, files dropped in a watched folder, emails read by the app, command-line and admin consoles, server actions, functions in the cloud, mobile deep links, browser extensions, plugins and themes, signed links, programs started by the app, calls to other services, the server's open ports, the CI, tools given to an AI model.

## For each door

Verb and path, who may call it, where that is checked (file), what it reads or changes, and what it hands out.
