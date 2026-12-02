#include "FileDownloader.h"
#include <Common/Logger.h>

#include <stdexcept>
#include <boost/asio.hpp>
#include <boost/asio/ssl.hpp>

namespace asio = boost::asio;

using namespace std;
using namespace asio;
using asio::ip::tcp;
using namespace MillLogger;

void FileDownloader::DownloadFile(const URL& url, const fs::path& outFilePath)
{
	MILL_LOG("Downloading file: " + url.ToString());

	const std::string serverName = "s3.amazonaws.com";
	const std::string getCommand = url.ToString().substr(24);

	// TODO: Create directories

	std::ofstream ofs(outFilePath, std::ofstream::out);
	GetFile(serverName, getCommand, ofs);
	ofs.close();
}

void FileDownloader::GetFile(const std::string& serverName, const std::string& getCommand, std::ofstream& outFile)
{
	boost::system::error_code errorCode;
	asio::io_context ioService;
	asio::ssl::context ctx(asio::ssl::context::sslv23);
	ctx.set_default_verify_paths();
	asio::ssl::stream<asio::ip::tcp::socket> socket(ioService, ctx);

	// Get a list of endpoints corresponding to the server name.
	tcp::resolver resolver(ioService);
	const auto endpoints = resolver.resolve(serverName, "https");

	socket.set_verify_mode(asio::ssl::verify_peer);
	socket.set_verify_callback(asio::ssl::host_name_verification(serverName));
	if (!SSL_set_tlsext_host_name(socket.native_handle(), serverName.c_str())) {
		throw std::runtime_error("TLS server name setup failed");
	}
	asio::connect(socket.lowest_layer(), endpoints, errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	socket.handshake(asio::ssl::stream_base::client, errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	asio::streambuf request;
	std::ostream request_stream(&request);

	request_stream << "GET " << getCommand << " HTTP/1.1\r\n";
	request_stream << "Host: " << serverName << "\r\n";
	request_stream << "Accept: */*\r\n";
	request_stream << "Connection: close\r\n\r\n";

	// Send the request.
	asio::write(socket, request, errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	// Read the response status line.
	asio::streambuf response;
	asio::read_until(socket, response, "\r\n", errorCode);
	if (errorCode) throw boost::system::system_error(errorCode);

	// Check that response is OK.
	std::istream response_stream(&response);
	std::string http_version;
	response_stream >> http_version;
	unsigned int status_code = 0;
	response_stream >> status_code;
	std::string status_message;
	std::getline(response_stream, status_message);
	if (!response_stream || http_version != "HTTP/1.1" && http_version != "HTTP/1.0" || status_code != 200) {
		throw std::runtime_error("Unexpected HTTP download response");
	}

	// Read the response headers, which are terminated by a blank line.
	asio::read_until(socket, response, "\r\n\r\n");

	// Process the response headers.
	std::string header;
	while (std::getline(response_stream, header) && header != "\r")
	{
	}

	// Write whatever content we already have to output.
	if (response.size() > 0)
	{
		outFile << &response;
	}
	// Read until EOF, writing data to output as we go.
	while (asio::read(socket, response, asio::transfer_at_least(1), errorCode))
	{
		outFile << &response;
	}
}
